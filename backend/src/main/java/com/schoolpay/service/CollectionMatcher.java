package com.schoolpay.service;

import com.schoolpay.dto.CollectionClose.*;
import java.math.BigDecimal;
import java.util.*;
import static java.math.BigDecimal.ZERO;

/** Provider deductions are statement inputs. Do not deduct platform fees twice. */
public final class CollectionMatcher {
    private CollectionMatcher() {}

    public static Result compare(List<Receipt> ledger, Evidence evidence) {
        var issues = new ArrayList<String>();
        var unmatched = new LinkedHashMap<String, Receipt>();
        BigDecimal cash = ZERO;
        for (var row : ledger) {
            if (!"ETB".equals(row.currency()) || row.principal().signum() <= 0
                    || row.gross().compareTo(row.principal()) < 0
                    || row.gross().subtract(row.principal()).compareTo(row.platformFee()) > 0)
                issues.add("Check currency or fees on receipt " + row.id());
            if (!row.allocated() || row.charge() == null)
                issues.add("Check charge allocation on receipt " + row.id());
            if ("CASH".equals(row.method())) cash = cash.add(row.gross());
            else if (row.reference() == null || row.reference().isBlank()
                    || unmatched.putIfAbsent(row.reference(), row) != null)
                issues.add("Check reference on receipt " + row.id());
        }
        var variance = evidence.counted().subtract(cash);
        if (variance.signum() != 0) issues.add("Cash variance ETB " + variance.toPlainString());

        var seen = new HashSet<String>();
        var batches = new LinkedHashMap<String, BigDecimal>();
        var methods = new HashMap<String, String>();
        BigDecimal net = ZERO;
        for (var row : evidence.statements()) {
            if ("CASH".equals(row.method()) || !seen.add(row.reference())
                    || row.deductions().compareTo(row.gross()) > 0
                    || !methods.computeIfAbsent(row.batch(), k -> row.method()).equals(row.method()))
                throw new IllegalArgumentException("Check duplicate references, batch methods and deductions.");
            var payment = unmatched.remove(row.reference());
            if (payment == null) issues.add("Statement only " + row.reference());
            else if (!payment.method().equals(row.method()) || payment.gross().compareTo(row.gross()) != 0)
                issues.add("Method or gross differs for " + row.reference());
            var amount = row.gross().subtract(row.deductions());
            net = net.add(amount);
            batches.merge(row.batch(), amount, BigDecimal::add);
        }
        unmatched.keySet().forEach(ref -> issues.add("Missing statement " + ref));
        var bank = new HashSet<String>();
        var paid = new HashSet<String>();
        BigDecimal deposited = ZERO;
        for (var row : evidence.deposits()) {
            if (!paid.add(row.batch()) || !bank.add(row.bankReference().toUpperCase(Locale.ROOT)))
                throw new IllegalArgumentException("Duplicate deposit batch or bank reference.");
            deposited = deposited.add(row.amount());
            var expected = batches.remove(row.batch());
            if (expected == null) issues.add("Deposit only " + row.batch());
            else if (expected.compareTo(row.amount()) != 0)
                issues.add("Deposit variance " + row.batch() + " ETB " + row.amount().subtract(expected).toPlainString());
        }
        batches.keySet().forEach(batch -> issues.add("Missing deposit " + batch));
        return new Result(cash, variance, net, deposited, List.copyOf(issues));
    }
}
