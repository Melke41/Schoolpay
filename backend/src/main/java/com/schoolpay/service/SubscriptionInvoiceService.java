package com.schoolpay.service;

import com.lowagie.text.*;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import com.lowagie.text.pdf.draw.LineSeparator;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.model.School;
import com.schoolpay.model.Subscription;
import com.schoolpay.repository.SubscriptionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.Month;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.util.Locale;

@Service
@RequiredArgsConstructor
@Slf4j
@com.schoolpay.annotation.CrossTenantAccess(reason = "Supports SUPER_ADMIN unscoped invoice downloads and tenant verification")
public class SubscriptionInvoiceService {

    private final SubscriptionRepository subscriptionRepository;

    public byte[] generateInvoice(Long subscriptionId, Long schoolId) {
        Subscription subscription;
        if (schoolId != null) {
            subscription = subscriptionRepository.findByIdAndSchoolId(subscriptionId, schoolId)
                    .orElseGet(() -> {
                        subscriptionRepository.findById(subscriptionId).ifPresent(s -> {
                            if (s.getSchool() == null || !s.getSchool().getId().equals(schoolId)) {
                                throw new TenantAccessException("Access denied for this invoice");
                            }
                        });
                        throw new ResourceNotFoundException("Subscription not found");
                    });
        } else {
            subscription = subscriptionRepository.findById(subscriptionId)
                    .orElseThrow(() -> new ResourceNotFoundException("Subscription not found"));
        }

        if (!"PAID".equalsIgnoreCase(subscription.getStatus())) {
            throw new RuntimeException("Invoice is only available for paid subscriptions");
        }

        try {
            return buildInvoicePdf(subscription);
        } catch (Exception e) {
            log.error("Failed to generate subscription invoice PDF: {}", e.getMessage(), e);
            throw new RuntimeException("Failed to generate subscription invoice: " + e.getMessage(), e);
        }
    }

    private byte[] buildInvoicePdf(Subscription subscription) throws Exception {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();

        // A4 page size (595 x 842 pt)
        Document document = new Document(PageSize.A4, 36, 36, 36, 36);
        PdfWriter.getInstance(document, baos);
        document.open();

        // Palette
        Color NAVY = new Color(10, 22, 40);         // #0A1628
        Color BLUE = new Color(26, 86, 219);        // #1A56DB
        Color LIGHT_BG = new Color(248, 250, 252);  // #F8FAFC
        Color BORDER_COLOR = new Color(226, 232, 240); // #E2E8F0
        Color TEXT_DARK = new Color(15, 23, 42);
        Color TEXT_MUTED = new Color(100, 116, 139);
        Color GREEN_PAID = new Color(22, 101, 52);

        // Fonts
        Font brandFont = new Font(Font.HELVETICA, 18, Font.BOLD, Color.WHITE);
        Font brandSubFont = new Font(Font.HELVETICA, 9, Font.NORMAL, new Color(203, 213, 225));
        Font brandContactFont = new Font(Font.HELVETICA, 8, Font.NORMAL, new Color(147, 197, 253));

        Font invHeaderTitle = new Font(Font.HELVETICA, 16, Font.BOLD, Color.WHITE);
        Font invHeaderNumber = new Font(Font.HELVETICA, 10, Font.BOLD, new Color(191, 219, 254));

        Font sectionLabelFont = new Font(Font.HELVETICA, 8, Font.BOLD, TEXT_MUTED);
        Font boldTextFont = new Font(Font.HELVETICA, 10, Font.BOLD, TEXT_DARK);
        Font regularTextFont = new Font(Font.HELVETICA, 9, Font.NORMAL, TEXT_DARK);
        Font statusPaidFont = new Font(Font.HELVETICA, 9, Font.BOLD, GREEN_PAID);

        Font tableHeaderFont = new Font(Font.HELVETICA, 9, Font.BOLD, NAVY);
        Font tableItemBold = new Font(Font.HELVETICA, 9, Font.BOLD, TEXT_DARK);
        Font tableItemSub = new Font(Font.HELVETICA, 8, Font.NORMAL, TEXT_MUTED);
        Font tableItemRegular = new Font(Font.HELVETICA, 9, Font.NORMAL, TEXT_DARK);

        Font totalLabelFont = new Font(Font.HELVETICA, 9, Font.BOLD, TEXT_MUTED);
        Font totalValFont = new Font(Font.HELVETICA, 9, Font.BOLD, TEXT_DARK);
        Font grandTotalLabelFont = new Font(Font.HELVETICA, 11, Font.BOLD, NAVY);
        Font grandTotalValFont = new Font(Font.HELVETICA, 12, Font.BOLD, BLUE);

        Font footerBold = new Font(Font.HELVETICA, 9, Font.BOLD, TEXT_DARK);
        Font footerText = new Font(Font.HELVETICA, 8, Font.NORMAL, TEXT_MUTED);

        String invoiceNumber = String.format("SP-INV-%06d", subscription.getId());
        School school = subscription.getSchool();
        String schoolName = school != null ? school.getName() : "School";
        String schoolAddress = (school != null && school.getAddress() != null && !school.getAddress().isBlank())
                ? school.getAddress() : "Ethiopia";
        String schoolPhone = (school != null && school.getPhone() != null && !school.getPhone().isBlank())
                ? school.getPhone() : "";

        String periodName = Month.of(subscription.getBillingMonth()).getDisplayName(TextStyle.FULL, Locale.ENGLISH)
                + " " + subscription.getBillingYear();

        String invoiceDateStr = subscription.getCreatedAt() != null
                ? subscription.getCreatedAt().format(DateTimeFormatter.ofPattern("MMMM d, yyyy"))
                : YearMonth.of(subscription.getBillingYear(), subscription.getBillingMonth()).atDay(1)
                .format(DateTimeFormatter.ofPattern("MMMM d, yyyy"));

        String dueDateStr = subscription.getDueDate() != null
                ? subscription.getDueDate().format(DateTimeFormatter.ofPattern("MMMM d, yyyy"))
                : YearMonth.of(subscription.getBillingYear(), subscription.getBillingMonth()).atEndOfMonth()
                .format(DateTimeFormatter.ofPattern("MMMM d, yyyy"));

        // ── 1. HEADER BAND ──────────────────────────────────────────────────
        PdfPTable header = new PdfPTable(2);
        header.setWidthPercentage(100);
        header.setWidths(new float[]{60, 40});

        PdfPCell headerLeft = new PdfPCell();
        headerLeft.setBackgroundColor(NAVY);
        headerLeft.setPadding(16);
        headerLeft.setBorder(Rectangle.NO_BORDER);
        headerLeft.addElement(new Paragraph("SchoolPay", brandFont));
        Paragraph subp = new Paragraph("Ethiopia’s School Payment Platform", brandSubFont);
        subp.setSpacingBefore(2);
        headerLeft.addElement(subp);
        Paragraph contp = new Paragraph("schoolpay.et · support@schoolpay.et", brandContactFont);
        contp.setSpacingBefore(3);
        headerLeft.addElement(contp);

        PdfPCell headerRight = new PdfPCell();
        headerRight.setBackgroundColor(NAVY);
        headerRight.setPadding(16);
        headerRight.setBorder(Rectangle.NO_BORDER);
        headerRight.setHorizontalAlignment(Element.ALIGN_RIGHT);

        Paragraph invP = new Paragraph("INVOICE", invHeaderTitle);
        invP.setAlignment(Element.ALIGN_RIGHT);
        headerRight.addElement(invP);

        Paragraph invNumP = new Paragraph("#" + invoiceNumber, invHeaderNumber);
        invNumP.setAlignment(Element.ALIGN_RIGHT);
        invNumP.setSpacingBefore(4);
        headerRight.addElement(invNumP);

        header.addCell(headerLeft);
        header.addCell(headerRight);
        document.add(header);

        document.add(new Paragraph(" "));

        // ── 2. BILLED TO & INVOICE METADATA ────────────────────────────────
        PdfPTable metaTable = new PdfPTable(2);
        metaTable.setWidthPercentage(100);
        metaTable.setWidths(new float[]{55, 45});

        // Billed To Column
        PdfPCell billedToCell = new PdfPCell();
        billedToCell.setBorder(Rectangle.NO_BORDER);
        billedToCell.setPadding(6);

        Paragraph billedLabel = new Paragraph("BILLED TO:", sectionLabelFont);
        billedLabel.setSpacingAfter(4);
        billedToCell.addElement(billedLabel);
        billedToCell.addElement(new Paragraph(schoolName, boldTextFont));
        if (!schoolAddress.isBlank()) {
            billedToCell.addElement(new Paragraph(schoolAddress, regularTextFont));
        }
        if (!schoolPhone.isBlank()) {
            billedToCell.addElement(new Paragraph(schoolPhone, regularTextFont));
        }

        // Invoice Meta Column
        PdfPCell metaRightCell = new PdfPCell();
        metaRightCell.setBorder(Rectangle.NO_BORDER);
        metaRightCell.setPadding(6);

        Paragraph invDateLabel = new Paragraph("INVOICE DATE:", sectionLabelFont);
        invDateLabel.setSpacingAfter(2);
        metaRightCell.addElement(invDateLabel);
        metaRightCell.addElement(new Paragraph(invoiceDateStr, regularTextFont));

        Paragraph dueDateLabel = new Paragraph("DUE DATE:", sectionLabelFont);
        dueDateLabel.setSpacingBefore(6);
        dueDateLabel.setSpacingAfter(2);
        metaRightCell.addElement(dueDateLabel);
        metaRightCell.addElement(new Paragraph(dueDateStr, regularTextFont));

        Paragraph statusLabel = new Paragraph("STATUS:", sectionLabelFont);
        statusLabel.setSpacingBefore(6);
        statusLabel.setSpacingAfter(2);
        metaRightCell.addElement(statusLabel);
        metaRightCell.addElement(new Paragraph("✓ PAID", statusPaidFont));

        metaTable.addCell(billedToCell);
        metaTable.addCell(metaRightCell);
        document.add(metaTable);

        document.add(new Paragraph(" "));

        // ── 3. LINE ITEMS TABLE ─────────────────────────────────────────────
        PdfPTable itemsTable = new PdfPTable(4);
        itemsTable.setWidthPercentage(100);
        itemsTable.setWidths(new float[]{55, 12, 16, 17});

        // Table Header
        addTableHeaderCell(itemsTable, "DESCRIPTION", Element.ALIGN_LEFT, tableHeaderFont, LIGHT_BG, BORDER_COLOR);
        addTableHeaderCell(itemsTable, "QTY", Element.ALIGN_CENTER, tableHeaderFont, LIGHT_BG, BORDER_COLOR);
        addTableHeaderCell(itemsTable, "UNIT PRICE", Element.ALIGN_RIGHT, tableHeaderFont, LIGHT_BG, BORDER_COLOR);
        addTableHeaderCell(itemsTable, "TOTAL", Element.ALIGN_RIGHT, tableHeaderFont, LIGHT_BG, BORDER_COLOR);

        // Line Item Row
        PdfPCell descCell = new PdfPCell();
        descCell.setPadding(10);
        descCell.setBorderColor(BORDER_COLOR);
        descCell.setBorderWidth(0.5f);
        descCell.addElement(new Paragraph("SchoolPay Platform Subscription — " + periodName, tableItemBold));
        String details = "Digital school fee payment management platform";
        if (subscription.getActiveStudents() != null && subscription.getMonthlyRate() != null
                && subscription.getServiceFrom() != null) {
            details = subscription.getActiveStudents() + " active students at issue. Monthly rate ETB "
                    + formatAmount(subscription.getMonthlyRate()) + ". Service from " + subscription.getServiceFrom();
        }
        Paragraph descSub = new Paragraph(details, tableItemSub);
        descSub.setSpacingBefore(2);
        descCell.addElement(descSub);
        itemsTable.addCell(descCell);

        PdfPCell qtyCell = new PdfPCell(new Phrase("1", tableItemRegular));
        qtyCell.setHorizontalAlignment(Element.ALIGN_CENTER);
        qtyCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        qtyCell.setPadding(10);
        qtyCell.setBorderColor(BORDER_COLOR);
        qtyCell.setBorderWidth(0.5f);
        itemsTable.addCell(qtyCell);

        String formattedAmount = "ETB " + formatAmount(subscription.getAmount());

        PdfPCell unitCell = new PdfPCell(new Phrase(formattedAmount, tableItemRegular));
        unitCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
        unitCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        unitCell.setPadding(10);
        unitCell.setBorderColor(BORDER_COLOR);
        unitCell.setBorderWidth(0.5f);
        itemsTable.addCell(unitCell);

        PdfPCell totalItemCell = new PdfPCell(new Phrase(formattedAmount, tableItemRegular));
        totalItemCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
        totalItemCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        totalItemCell.setPadding(10);
        totalItemCell.setBorderColor(BORDER_COLOR);
        totalItemCell.setBorderWidth(0.5f);
        itemsTable.addCell(totalItemCell);

        document.add(itemsTable);

        // ── 4. SUBTOTAL & TOTALS ─────────────────────────────────────────────
        PdfPTable totalsTable = new PdfPTable(2);
        totalsTable.setWidthPercentage(100);
        totalsTable.setWidths(new float[]{65, 35});

        addTotalRow(totalsTable, "SUBTOTAL:", formattedAmount, totalLabelFont, totalValFont, false);
        addTotalRow(totalsTable, "TAX (0%):", "ETB 0.00", totalLabelFont, totalValFont, false);
        addTotalRow(totalsTable, "TOTAL:", formattedAmount, grandTotalLabelFont, grandTotalValFont, true);

        document.add(totalsTable);

        document.add(new Paragraph(" "));

        // ── 5. PAYMENT DETAILS (Only if PAID) ──────────────────────────────
        String paymentMethod = "Telebirr";
        String reference = "-";
        String notes = subscription.getNotes();
        if (notes != null && !notes.isBlank()) {
            if (notes.toLowerCase().contains("cbe")) {
                paymentMethod = "CBE Birr";
            } else if (notes.toLowerCase().contains("telebirr")) {
                paymentMethod = "Telebirr";
            }
            if (notes.contains("SPY-")) {
                int idx = notes.indexOf("SPY-");
                String rest = notes.substring(idx).trim();
                int spaceIdx = rest.indexOf(' ');
                reference = spaceIdx > 0 ? rest.substring(0, spaceIdx) : rest;
            } else {
                reference = notes;
            }
        }
        if ("-".equals(reference)) {
            reference = String.format("SPY-%06d", subscription.getId());
        }

        String paidAtStr = subscription.getPaidAt() != null
                ? subscription.getPaidAt().format(DateTimeFormatter.ofPattern("MMMM d, yyyy h:mm a"))
                : invoiceDateStr;

        PdfPTable paymentBox = new PdfPTable(1);
        paymentBox.setWidthPercentage(100);
        PdfPCell paymentCell = new PdfPCell();
        paymentCell.setBackgroundColor(LIGHT_BG);
        paymentCell.setPadding(12);
        paymentCell.setBorderColor(BORDER_COLOR);
        paymentCell.setBorderWidth(0.5f);

        Paragraph payDetailsTitle = new Paragraph("PAYMENT DETAILS:", sectionLabelFont);
        payDetailsTitle.setSpacingAfter(4);
        paymentCell.addElement(payDetailsTitle);

        paymentCell.addElement(new Paragraph("Method: " + paymentMethod, regularTextFont));
        paymentCell.addElement(new Paragraph("Reference: " + reference, regularTextFont));
        paymentCell.addElement(new Paragraph("Paid At: " + paidAtStr, regularTextFont));

        paymentBox.addCell(paymentCell);
        document.add(paymentBox);

        document.add(new Paragraph(" "));
        addDivider(document);

        // ── 6. FOOTER ───────────────────────────────────────────────────────
        Paragraph f1 = new Paragraph("Thank you for using SchoolPay!", footerBold);
        f1.setAlignment(Element.ALIGN_CENTER);
        f1.setSpacingBefore(6);
        document.add(f1);

        Paragraph f2 = new Paragraph("For support: support@schoolpay.et", footerText);
        f2.setAlignment(Element.ALIGN_CENTER);
        f2.setSpacingBefore(2);
        document.add(f2);

        Paragraph f3 = new Paragraph("This is an official tax invoice.", footerText);
        f3.setAlignment(Element.ALIGN_CENTER);
        f3.setSpacingBefore(2);
        document.add(f3);

        document.close();
        return baos.toByteArray();
    }

    private void addTableHeaderCell(PdfPTable table, String text, int align, Font font, Color bg, Color border) {
        PdfPCell cell = new PdfPCell(new Phrase(text, font));
        cell.setHorizontalAlignment(align);
        cell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        cell.setBackgroundColor(bg);
        cell.setPadding(8);
        cell.setBorderColor(border);
        cell.setBorderWidth(0.5f);
        table.addCell(cell);
    }

    private void addTotalRow(PdfPTable table, String label, String value, Font labelFont, Font valFont, boolean isGrandTotal) {
        PdfPCell emptyLeft = new PdfPCell();
        emptyLeft.setBorder(Rectangle.NO_BORDER);

        PdfPTable inner = new PdfPTable(2);
        inner.setWidthPercentage(100);
        try {
            inner.setWidths(new float[]{50, 50});
        } catch (DocumentException ignored) {}

        PdfPCell lCell = new PdfPCell(new Phrase(label, labelFont));
        lCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
        lCell.setBorder(Rectangle.NO_BORDER);
        lCell.setPadding(isGrandTotal ? 6 : 3);

        PdfPCell vCell = new PdfPCell(new Phrase(value, valFont));
        vCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
        vCell.setBorder(Rectangle.NO_BORDER);
        vCell.setPadding(isGrandTotal ? 6 : 3);

        if (isGrandTotal) {
            Color BORDER_COLOR = new Color(226, 232, 240);
            lCell.setBorderWidthTop(1.0f);
            lCell.setBorderColorTop(BORDER_COLOR);
            vCell.setBorderWidthTop(1.0f);
            vCell.setBorderColorTop(BORDER_COLOR);
        }

        inner.addCell(lCell);
        inner.addCell(vCell);

        PdfPCell wrapper = new PdfPCell(inner);
        wrapper.setBorder(Rectangle.NO_BORDER);

        table.addCell(emptyLeft);
        table.addCell(wrapper);
    }

    private void addDivider(Document doc) throws DocumentException {
        LineSeparator line = new LineSeparator();
        line.setLineColor(new Color(226, 232, 240));
        line.setLineWidth(0.5f);
        Chunk lineChunk = new Chunk(line);
        Paragraph p = new Paragraph();
        p.add(lineChunk);
        p.setSpacingBefore(6);
        p.setSpacingAfter(6);
        doc.add(p);
    }

    private String formatAmount(BigDecimal amount) {
        if (amount == null) return "0.00";
        NumberFormat nf = NumberFormat.getNumberInstance(Locale.US);
        nf.setMinimumFractionDigits(2);
        nf.setMaximumFractionDigits(2);
        return nf.format(amount);
    }
}
