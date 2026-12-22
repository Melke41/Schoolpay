package com.schoolpay.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class CollectionClose {
    private CollectionClose() {}

    public record Receipt(long id, long student, Long charge, boolean allocated, String method,
                          String reference, String currency, BigDecimal principal, BigDecimal gross,
                          BigDecimal platformFee) {}

    public record Statement(@NotBlank @Pattern(regexp="[A-Z0-9_]{1,30}") String method,
                            @NotBlank @Pattern(regexp="[a-zA-Z0-9][a-zA-Z0-9_./:-]{0,254}") String reference,
                            @NotNull @Digits(integer=12, fraction=2) @Positive BigDecimal gross,
                            @NotNull @Digits(integer=12, fraction=2) @PositiveOrZero BigDecimal deductions,
                            @NotBlank @Pattern(regexp="[a-zA-Z0-9][a-zA-Z0-9_./:-]{0,99}") String batch) {}

    public record Deposit(@NotBlank @Pattern(regexp="[a-zA-Z0-9][a-zA-Z0-9_./:-]{0,99}") String batch,
                          @NotBlank @Pattern(regexp="[a-zA-Z0-9][a-zA-Z0-9_./:-]{0,99}") String bankReference,
                          @NotNull @Digits(integer=14, fraction=2) @PositiveOrZero BigDecimal amount) {}

    public record Evidence(@NotNull @Digits(integer=14, fraction=2) @PositiveOrZero BigDecimal counted,
                           @NotNull @Size(max=5000) List<@NotNull @Valid Statement> statements,
                           @NotNull @Size(max=5000) List<@NotNull @Valid Deposit> deposits) {}

    public record Request(@NotBlank String snapshot, @NotNull @PositiveOrZero Integer revision,
                          @NotBlank @Size(max=300) String reason, @NotNull LocalDate dueOn,
                          @NotNull @Valid Evidence evidence) {}

    public record Result(BigDecimal cashExpected, BigDecimal cashVariance, BigDecimal expectedNet,
                         BigDecimal deposited, List<String> issues) {}

    public record Entry(long id, LocalDate day, int revision, long preparedBy, Instant preparedAt,
                        LocalDate dueOn, String reason, int issueCount, Long approvedBy, Instant approvedAt) {}

    public record Archive(Entry entry, List<Receipt> receipts, Evidence evidence, Result result) {}

    public record Notices(String state, long total) {}

    public record View(String snapshot, long actor, List<Receipt> receipts, List<Entry> history,
                       Archive saved, boolean changed, List<Notices> notices) {}
}
