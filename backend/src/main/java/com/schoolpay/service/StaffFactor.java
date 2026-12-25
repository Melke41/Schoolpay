package com.schoolpay.service;

import com.schoolpay.exception.UnauthorizedException;
import org.apache.commons.codec.binary.Base32;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.Instant;
import java.util.*;

@Service
public class StaffFactor {
    private final JdbcTemplate db;
    private final SecureRandom random = new SecureRandom();
    private final SecretKeySpec key;
    private final boolean required;

    public StaffFactor(JdbcTemplate db, Environment environment,
                       @Value("${STAFF_MFA_KEY:}") String encoded,
                       @Value("${STAFF_MFA_REQUIRED:false}") boolean enabled) {
        this.db = db;
        required = enabled || environment.acceptsProfiles(Profiles.of("prod","staging"));
        byte[] material = encoded.isBlank() ? new byte[0] : Base64.getDecoder().decode(encoded);
        if ((required || material.length > 0) && material.length != 32)
            throw new IllegalStateException("STAFF_MFA_KEY must contain a Base64-encoded 32-byte key.");
        key = material.length == 0 ? null : new SecretKeySpec(material,"AES");
    }

    public boolean required() { return required; }
    public record Check(String step, String setup, List<String> recovery) {
        @Override public String toString() { return "Staff factor check"; }
    }

    private byte[] bytes(int n) {
        byte[] data = new byte[n];
        random.nextBytes(data);
        return data;
    }

    private byte[] crypt(long id, byte[] value, boolean encrypt) {
        if (key == null) throw new IllegalStateException("Staff factor key unavailable.");
        try {
            byte[] nonce = encrypt ? bytes(12) : Arrays.copyOf(value,12);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(encrypt ? Cipher.ENCRYPT_MODE : Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,nonce));
            cipher.updateAAD(ByteBuffer.allocate(8).putLong(id).array());
            if (!encrypt) return cipher.doFinal(value,12,value.length-12);
            byte[] encrypted = cipher.doFinal(value);
            return ByteBuffer.allocate(12+encrypted.length).put(nonce).put(encrypted).array();
        } catch (GeneralSecurityException e) { throw new IllegalStateException("Factor storage unavailable."); }
    }

    public static String digest(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }

    // RFC 6238, six digits and a thirty-second period for standard authenticator apps.
    static String code(byte[] secret, long step) {
        try {
            Mac mac = Mac.getInstance("HmacSHA1");
            mac.init(new SecretKeySpec(secret,"HmacSHA1"));
            byte[] result = mac.doFinal(ByteBuffer.allocate(8).putLong(step).array());
            int offset = result[result.length-1] & 15;
            int number = ByteBuffer.wrap(result,offset,4).getInt() & 0x7fffffff;
            return String.format(Locale.ROOT,"%06d",number % 1_000_000);
        } catch (GeneralSecurityException e) { throw new IllegalStateException(e); }
    }

    @Transactional
    public Check check(long admin, String supplied) {
        return checkWithinTransaction(admin,supplied);
    }

    private Check checkWithinTransaction(long admin, String supplied) {
        db.queryForObject("select id from admins where id=? and is_active for update",Long.class,admin);
        var records = db.queryForList("""
                select sealed_secret,confirmed,last_step,issued_at < now()-interval '10 minutes' as expired
                from staff_factors where admin_id=? for update
                """,admin);
        if (records.isEmpty() && !required) return new Check(null,null,null);
        String input = supplied == null ? "" : supplied.trim().replace("-","").toUpperCase(Locale.ROOT);
        boolean confirmed = !records.isEmpty() && Boolean.TRUE.equals(records.get(0).get("confirmed"));
        if (!confirmed && input.isEmpty()) {
            byte[] secret = bytes(20);
            db.update("""
                    insert into staff_factors(admin_id,sealed_secret) values(?,?)
                    on conflict(admin_id) do update set sealed_secret=excluded.sealed_secret,issued_at=now(),last_step=-1
                    """,admin,Base64.getEncoder().encodeToString(crypt(admin,secret,true)));
            return new Check("SETUP",new Base32().encodeToString(secret),null);
        }
        if (input.isEmpty()) return new Check("VERIFY",null,null);
        if (records.isEmpty() || (!confirmed && Boolean.TRUE.equals(records.get(0).get("expired"))))
            throw new UnauthorizedException("Setup expired. Start sign-in again.");
        if (confirmed && input.matches("[A-F0-9]{32}") && db.update(
                "delete from staff_recovery where admin_id=? and code_digest=?",admin,digest(input)) == 1)
            return new Check(null,null,null);
        var record = records.get(0);
        var secret = crypt(admin,Base64.getDecoder().decode((String)record.get("sealed_secret")),false);
        long match = matchedStep(secret,input);
        if (match <= ((Number)record.get("last_step")).longValue())
            throw new UnauthorizedException("Use a new authenticator code or an unused recovery code.");
        db.update("update staff_factors set confirmed=true,last_step=? where admin_id=?",match,admin);
        if (confirmed) return new Check(null,null,null);
        return newCodes(admin);
    }

    private long matchedStep(byte[] secret,String input) {
        long now = Instant.now().getEpochSecond()/30;
        long match = -1;
        for (long step=now-1;step<=now+1;step++) {
            if (MessageDigest.isEqual(code(secret,step).getBytes(StandardCharsets.US_ASCII),
                    input.getBytes(StandardCharsets.US_ASCII))) match=step;
        }
        return match;
    }

    private Check newCodes(long admin) {
        db.update("delete from staff_recovery where admin_id=?",admin);
        var codes = new ArrayList<String>();
        for (int i=0;i<8;i++) {
            String recovery = HexFormat.of().withUpperCase().formatHex(bytes(16));
            db.update("insert into staff_recovery(admin_id,code_digest) values(?,?)",admin,digest(recovery));
            codes.add(recovery);
        }
        return new Check(null,null,codes);
    }

    @Transactional
    public Check recoverPassword(long admin,String priorHash,String backup,String otp,String nextHash) {
        var valid=db.queryForList("""
                select id from admins where id=? and password_hash=? and is_active
                and temporary_password_expires is null for update
                """, Long.class,admin,priorHash);
        if (valid.isEmpty() || otp==null || !otp.matches("[0-9]{6}") || !backup.matches("[A-Fa-f0-9]{32}")
                || db.update("delete from staff_recovery where admin_id=? and code_digest=?",
                    admin,digest(backup.toUpperCase(Locale.ROOT)))!=1)
            throw new UnauthorizedException("Recovery could not be verified.");
        Check verified=checkWithinTransaction(admin,otp);
        if (verified.step()!=null) throw new UnauthorizedException("Recovery could not be verified.");
        db.update("update admins set password_hash=? where id=?",nextHash,admin);
        return newCodes(admin);
    }

    @Transactional
    public Check activate(long admin,String priorHash,String otp,String nextHash) {
        var valid=db.queryForList("""
                select id from admins where id=? and password_hash=? and is_active
                and temporary_password_expires>now() for update
                """, Long.class,admin,priorHash);
        if (valid.isEmpty()) throw new UnauthorizedException("Request a fresh invitation.");
        var result=checkWithinTransaction(admin,otp);
        if (result.step()==null) db.update("update admins set password_hash=?,temporary_password_expires=null where id=?",nextHash,admin);
        return result;
    }

    // Called inside the identity controller transaction after credential and session checks.
    public Check replace(long admin,UUID sid,String proof,String verification) {
        if (!org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive())
            throw new IllegalStateException("Factor update requires a transaction.");
        if (verification==null) {
            if (proof==null || proof.isBlank() || !Boolean.TRUE.equals(db.queryForObject(
                    "select exists(select 1 from staff_factors where admin_id=? and confirmed)",Boolean.class,admin))
                    || checkWithinTransaction(admin,proof).step()!=null)
                throw new com.schoolpay.exception.ConflictException("Enter a new authenticator code or unused recovery code.");
            var secret=bytes(20);
            db.update("""
                    insert into factor_replacement(admin_id,session_key,sealed_secret,expires_at)
                    values(?,?,?,now()+interval '10 minutes')
                    on conflict(admin_id) do update set session_key=excluded.session_key,
                    sealed_secret=excluded.sealed_secret,expires_at=excluded.expires_at
                    """,admin,sid,Base64.getEncoder().encodeToString(crypt(admin,secret,true)));
            return new Check("SETUP",new Base32().encodeToString(secret),null);
        }
        var encrypted=db.queryForList("""
                select sealed_secret from factor_replacement where admin_id=? and session_key=? and expires_at>now() for update
                """,String.class,admin,sid);
        if (encrypted.isEmpty()) throw new com.schoolpay.exception.ConflictException("Restart authenticator replacement.");
        long step=matchedStep(crypt(admin,Base64.getDecoder().decode(encrypted.get(0)),false),verification);
        if (step<0) throw new com.schoolpay.exception.ConflictException("Check your new six-digit code.");
        db.update("update staff_factors set sealed_secret=?,last_step=?,issued_at=now() where admin_id=?",
                encrypted.get(0),step,admin);
        db.update("delete from factor_replacement where admin_id=?",admin);
        db.update("update refresh_tokens set is_revoked=true where user_role in ('SCHOOL_ADMIN','SUPER_ADMIN') and user_id=? and not is_revoked",admin);
        return newCodes(admin);
    }
}
