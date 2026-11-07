package com.schoolpay.service;

import com.schoolpay.dto.*;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.Admin;
import com.schoolpay.model.CalendarType;
import com.schoolpay.model.FeeType;
import com.schoolpay.model.Payment;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.repository.FeeTypeRepository;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.repository.StudentChargeRepository;
import com.schoolpay.util.EthiopianCalendarUtil;
import com.schoolpay.model.StudentCharge;
import com.schoolpay.model.ChargeStatus;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.*;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.LocalDateTime;
import java.time.Month;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.util.*;
import java.util.stream.Collectors;

import com.lowagie.text.Document;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.Element;
import com.lowagie.text.PageSize;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.PdfWriter;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfPCell;
import com.schoolpay.model.Subscription;
import com.schoolpay.repository.SubscriptionRepository;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.util.PdfReportBuilder;

@Service
@RequiredArgsConstructor
public class ReportService {

    private final SchoolRepository schoolRepository;
    private final AdminRepository adminRepository;
    private final PaymentRepository paymentRepository;
    private final StudentRepository studentRepository;
    private final FeeTypeRepository feeTypeRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final PdfReportBuilder pdfBuilder;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private StudentChargeRepository studentChargeRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ChargeService chargeService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private FeeApplicabilityService feeApplicabilityService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.schoolpay.repository.PlatformFeeLedgerRepository platformFeeLedgerRepository;

    public MonthlyReportData buildReportData(Long schoolId, Integer month, Integer year, Long adminId) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        String generatedBy = "School Admin";
        if (adminId != null) {
            Optional<Admin> adminOpt = adminRepository.findById(adminId);
            if (adminOpt.isPresent() && adminOpt.get().getName() != null) {
                generatedBy = adminOpt.get().getName();
            }
        }

        CalendarType calType = school.getCalendarType() != null ? school.getCalendarType() : CalendarType.ETHIOPIAN;
        String monthName = EthiopianCalendarUtil.getMonthName(month, calType, "en");
        String generatedAt = LocalDateTime.now().format(DateTimeFormatter.ofPattern("MMMM d, yyyy 'at' h:mm a"));

        // 3. Get all PAID payments for school + month + year
        List<Payment> allPayments = paymentRepository.findBySchoolIdAndMonthAndYear(schoolId, month, year);
        List<Payment> paidPayments = allPayments.stream()
                .filter(p -> "PAID".equalsIgnoreCase(p.getStatus()))
                .collect(Collectors.toList());

        List<PaymentResponse> paymentResponses = paidPayments.stream().map(p -> PaymentResponse.builder()
                .id(p.getId())
                .studentId(p.getStudent() != null ? p.getStudent().getId() : null)
                .studentName(p.getStudent() != null ? p.getStudent().getFullName() : null)
                .studentGrade(p.getStudent() != null ? p.getStudent().getGrade() : null)
                .feeTypeId(p.getFeeType() != null ? p.getFeeType().getId() : null)
                .feeTypeName(p.getFeeType() != null ? p.getFeeType().getName() : null)
                .schoolId(schoolId)
                .amount(p.getAmount())
                .status(p.getStatus())
                .paymentMethod(p.getPaymentMethod())
                .txRef(p.getTxRef())
                .paidAt(p.getPaidAt())
                .month(p.getMonth())
                .year(p.getYear())
                .recordedByName(p.getRecordedBy() != null ? p.getRecordedBy().getName() : null)
                .createdAt(p.getCreatedAt())
                .build()
        ).collect(Collectors.toList());

        // 4. Build FeeTypeSummary list
        List<FeeType> activeFeeTypes = feeTypeRepository.findBySchoolIdAndIsActiveTrue(schoolId);
        List<FeeTypeSummary> feeTypeSummaries = new ArrayList<>();
        for (FeeType ft : activeFeeTypes) {
            List<Payment> matching = paidPayments.stream()
                    .filter(p -> p.getFeeType() != null && p.getFeeType().getId().equals(ft.getId()))
                    .collect(Collectors.toList());

            long count = matching.size();
            BigDecimal totalCollected = matching.stream()
                    .map(Payment::getAmount)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            feeTypeSummaries.add(FeeTypeSummary.builder()
                    .feeTypeName(ft.getName())
                    .feeTypeType(ft.getType())
                    .amount(ft.getAmount())
                    .paidCount(count)
                    .totalCollected(totalCollected)
                    .build());
        }

        // 5. Grand total
        BigDecimal grandTotal = paidPayments.stream()
                .map(Payment::getAmount)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        // 6. Build OutstandingStudent list
        List<Student> activeStudents = studentRepository.findBySchoolIdAndIsActiveTrue(schoolId);
        List<OutstandingStudent> outstandingStudents = new ArrayList<>();
        for (Student student : activeStudents) {
            List<String> unpaidFeeTypes = new ArrayList<>();
            BigDecimal totalDue = BigDecimal.ZERO;
            BigDecimal totalPaid = BigDecimal.ZERO;

            for (FeeType ft : activeFeeTypes) {
                BigDecimal ftDue = ft.getAmount() != null ? ft.getAmount() : BigDecimal.ZERO;
                totalDue = totalDue.add(ftDue);

                BigDecimal ftPaid = paidPayments.stream()
                        .filter(p -> p.getStudent() != null && p.getStudent().getId().equals(student.getId()) &&
                                     p.getFeeType() != null && p.getFeeType().getId().equals(ft.getId()))
                        .map(Payment::getAmount)
                        .filter(Objects::nonNull)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);

                totalPaid = totalPaid.add(ftPaid);

                if (ftPaid.compareTo(ftDue) < 0) {
                    unpaidFeeTypes.add(ft.getName());
                }
            }

            BigDecimal totalOutstanding = totalDue.subtract(totalPaid).max(BigDecimal.ZERO);

            if (!unpaidFeeTypes.isEmpty()) {
                outstandingStudents.add(OutstandingStudent.builder()
                        .studentName(student.getFullName())
                        .grade(student.getGrade())
                        .parentName(student.getParentName())
                        .parentPhone(student.getParentPhone())
                        .unpaidFeeTypes(unpaidFeeTypes)
                        .totalDue(totalDue)
                        .totalPaid(totalPaid)
                        .totalOutstanding(totalOutstanding)
                        .build());
            }
        }

        return MonthlyReportData.builder()
                .schoolName(school.getName())
                .monthName(monthName)
                .month(month)
                .year(year)
                .generatedAt(generatedAt)
                .generatedBy(generatedBy)
                .payments(paymentResponses)
                .feeTypeSummaries(feeTypeSummaries)
                .grandTotal(grandTotal)
                .totalPaymentsCount((long) paymentResponses.size())
                .outstandingStudents(outstandingStudents)
                .outstandingCount((long) outstandingStudents.size())
                .build();
    }

    public byte[] generateExcelReport(Long schoolId, Integer month, Integer year, Long adminId) {
        MonthlyReportData data = buildReportData(schoolId, month, year, adminId);

        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            IndexedColorMap colorMap = wb.getStylesSource().getIndexedColors();

            // Cache fee type categories for Sheet 1
            List<FeeType> allFeeTypes = feeTypeRepository.findBySchoolId(schoolId);
            Map<Long, String> feeTypeCategoryMap = allFeeTypes.stream()
                    .collect(Collectors.toMap(FeeType::getId, ft -> formatCategory(ft.getType()), (a, b) -> a));

            // Create Styles
            CellStyle titleBlueStyle = createTitleStyle(wb, new int[]{26, 86, 219}, colorMap);
            CellStyle titleAmberStyle = createTitleStyle(wb, new int[]{217, 119, 6}, colorMap);
            CellStyle subtitleStyle = createSubtitleStyle(wb);
            CellStyle headerNavyStyle = createHeaderStyle(wb, true, colorMap);
            CellStyle regularEvenStyle = createDataRowStyle(wb, false, false, colorMap);
            CellStyle regularOddStyle = createDataRowStyle(wb, true, false, colorMap);
            CellStyle currencyEvenStyle = createDataRowStyle(wb, false, true, colorMap);
            CellStyle currencyOddStyle = createDataRowStyle(wb, true, true, colorMap);
            CellStyle sectionHeaderStyle = createSectionHeaderStyle(wb);
            CellStyle grandTotalStyle = createGrandTotalStyle(wb, false, colorMap);
            CellStyle grandTotalCurrencyStyle = createGrandTotalStyle(wb, true, colorMap);
            CellStyle emptyStateStyle = createEmptyStateStyle(wb, false);
            CellStyle emptyStateGreenStyle = createEmptyStateStyle(wb, true);

            // Sheet 1: Payment Records
            buildPaymentRecordsSheet(wb, data, feeTypeCategoryMap, titleBlueStyle, subtitleStyle,
                    headerNavyStyle, regularEvenStyle, regularOddStyle, currencyEvenStyle, currencyOddStyle,
                    emptyStateStyle, grandTotalStyle);

            // Sheet 2: Summary
            buildSummarySheet(wb, data, titleBlueStyle, sectionHeaderStyle, headerNavyStyle,
                    regularEvenStyle, regularOddStyle, currencyEvenStyle, currencyOddStyle,
                    grandTotalStyle, grandTotalCurrencyStyle, emptyStateStyle, colorMap);

            // Sheet 3: Outstanding Fees
            buildOutstandingSheet(wb, data, titleAmberStyle, subtitleStyle, headerNavyStyle,
                    regularEvenStyle, regularOddStyle, currencyEvenStyle, currencyOddStyle,
                    emptyStateGreenStyle, grandTotalStyle, grandTotalCurrencyStyle);

            wb.write(baos);
            return baos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate Excel report: " + e.getMessage(), e);
        }
    }

    // ─────────────────────────────────────────────────────────────────
    // Sheet 1: Payment Records
    // ─────────────────────────────────────────────────────────────────
    private void buildPaymentRecordsSheet(XSSFWorkbook wb, MonthlyReportData data,
                                         Map<Long, String> feeTypeCategoryMap,
                                         CellStyle titleStyle, CellStyle subtitleStyle,
                                         CellStyle headerStyle, CellStyle regEven, CellStyle regOdd,
                                         CellStyle currEven, CellStyle currOdd,
                                         CellStyle emptyStyle, CellStyle footerStyle) {
        XSSFSheet sheet = wb.createSheet("Payment Records");
        sheet.setDisplayGridlines(true);

        // Column widths
        int[] widths = {5, 25, 12, 20, 12, 16, 12, 22, 20};
        for (int i = 0; i < widths.length; i++) {
            sheet.setColumnWidth(i, widths[i] * 256);
        }

        int rowIdx = 0;

        // Title row (Row 0)
        Row titleRow = sheet.createRow(rowIdx++);
        titleRow.setHeightInPoints(32);
        Cell titleCell = titleRow.createCell(0);
        titleCell.setCellValue("SchoolPay — Payment Records — " + data.getSchoolName() + " — " + data.getMonthName() + " " + data.getYear());
        titleCell.setCellStyle(titleStyle);
        for (int c = 1; c < 9; c++) {
            titleRow.createCell(c).setCellStyle(titleStyle);
        }
        sheet.addMergedRegion(new CellRangeAddress(0, 0, 0, 8));

        // Subtitle row (Row 1)
        Row subRow = sheet.createRow(rowIdx++);
        subRow.setHeightInPoints(20);
        Cell subCell = subRow.createCell(0);
        subCell.setCellValue("Generated on " + data.getGeneratedAt() + " by " + data.getGeneratedBy());
        subCell.setCellStyle(subtitleStyle);
        for (int c = 1; c < 9; c++) {
            subRow.createCell(c).setCellStyle(subtitleStyle);
        }
        sheet.addMergedRegion(new CellRangeAddress(1, 1, 0, 8));

        // Empty row (Row 2)
        sheet.createRow(rowIdx++).setHeightInPoints(10);

        // Header row (Row 3)
        String[] headers = {"#", "Student Name", "Grade", "Fee Type", "Category", "Amount (ETB)", "Method", "Paid At", "Recorded By"};
        Row headerRow = sheet.createRow(rowIdx++);
        headerRow.setHeightInPoints(24);
        for (int c = 0; c < headers.length; c++) {
            Cell cell = headerRow.createCell(c);
            cell.setCellValue(headers[c]);
            cell.setCellStyle(headerStyle);
        }

        // Data rows
        List<PaymentResponse> payments = data.getPayments();
        if (payments == null || payments.isEmpty()) {
            Row emptyRow = sheet.createRow(rowIdx++);
            emptyRow.setHeightInPoints(26);
            Cell emptyCell = emptyRow.createCell(0);
            emptyCell.setCellValue("No payments recorded for this period");
            emptyCell.setCellStyle(emptyStyle);
            for (int c = 1; c < 9; c++) {
                emptyRow.createCell(c).setCellStyle(emptyStyle);
            }
            sheet.addMergedRegion(new CellRangeAddress(rowIdx - 1, rowIdx - 1, 0, 8));
        } else {
            for (int i = 0; i < payments.size(); i++) {
                PaymentResponse p = payments.get(i);
                boolean isOdd = (i % 2 == 1);
                CellStyle rStyle = isOdd ? regOdd : regEven;
                CellStyle cStyle = isOdd ? currOdd : currEven;

                Row row = sheet.createRow(rowIdx++);
                row.setHeightInPoints(20);

                // #
                Cell c0 = row.createCell(0);
                c0.setCellValue(i + 1);
                c0.setCellStyle(rStyle);

                // Student Name
                Cell c1 = row.createCell(1);
                c1.setCellValue(p.getStudentName() != null ? p.getStudentName() : "-");
                c1.setCellStyle(rStyle);

                // Grade
                Cell c2 = row.createCell(2);
                c2.setCellValue(p.getStudentGrade() != null ? p.getStudentGrade() : "-");
                c2.setCellStyle(rStyle);

                // Fee Type
                Cell c3 = row.createCell(3);
                c3.setCellValue(p.getFeeTypeName() != null ? p.getFeeTypeName() : "-");
                c3.setCellStyle(rStyle);

                // Category
                Cell c4 = row.createCell(4);
                String cat = p.getFeeTypeId() != null ? feeTypeCategoryMap.getOrDefault(p.getFeeTypeId(), "Tuition") : "Tuition";
                c4.setCellValue(cat);
                c4.setCellStyle(rStyle);

                // Amount (ETB)
                Cell c5 = row.createCell(5);
                c5.setCellValue(p.getAmount() != null ? p.getAmount().doubleValue() : 0.0);
                c5.setCellStyle(cStyle);

                // Method
                Cell c6 = row.createCell(6);
                c6.setCellValue(p.getPaymentMethod() != null ? p.getPaymentMethod() : "CASH");
                c6.setCellStyle(rStyle);

                // Paid At
                Cell c7 = row.createCell(7);
                c7.setCellValue(formatPaidAt(p.getPaidAt()));
                c7.setCellStyle(rStyle);

                // Recorded By
                Cell c8 = row.createCell(8);
                c8.setCellValue(p.getRecordedByName() != null ? p.getRecordedByName() : "-");
                c8.setCellStyle(rStyle);
            }
        }

        // Footer row
        Row footerRow = sheet.createRow(rowIdx++);
        footerRow.setHeightInPoints(24);
        Cell footerCell = footerRow.createCell(0);
        footerCell.setCellValue("Total Payments: " + data.getTotalPaymentsCount() + " | Total Collected: ETB " + formatAmount(data.getGrandTotal()));
        footerCell.setCellStyle(footerStyle);
        for (int c = 1; c < 9; c++) {
            footerRow.createCell(c).setCellStyle(footerStyle);
        }
        sheet.addMergedRegion(new CellRangeAddress(rowIdx - 1, rowIdx - 1, 0, 8));
    }

    // ─────────────────────────────────────────────────────────────────
    // Sheet 2: Summary
    // ─────────────────────────────────────────────────────────────────
    private void buildSummarySheet(XSSFWorkbook wb, MonthlyReportData data,
                                  CellStyle titleStyle, CellStyle sectionStyle,
                                  CellStyle headerStyle, CellStyle regEven, CellStyle regOdd,
                                  CellStyle currEven, CellStyle currOdd,
                                  CellStyle totalStyle, CellStyle totalCurrStyle,
                                  CellStyle emptyStyle, IndexedColorMap colorMap) {
        XSSFSheet sheet = wb.createSheet("Summary");
        sheet.setDisplayGridlines(true);

        int[] widths = {25, 15, 20, 18, 22};
        for (int i = 0; i < widths.length; i++) {
            sheet.setColumnWidth(i, widths[i] * 256);
        }

        int rowIdx = 0;

        // Title row (Row 0)
        Row titleRow = sheet.createRow(rowIdx++);
        titleRow.setHeightInPoints(32);
        Cell titleCell = titleRow.createCell(0);
        titleCell.setCellValue("SchoolPay — Monthly Summary — " + data.getSchoolName() + " — " + data.getMonthName() + " " + data.getYear());
        titleCell.setCellStyle(titleStyle);
        for (int c = 1; c < 5; c++) {
            titleRow.createCell(c).setCellStyle(titleStyle);
        }
        sheet.addMergedRegion(new CellRangeAddress(0, 0, 0, 4));

        // Empty row
        sheet.createRow(rowIdx++).setHeightInPoints(10);

        // Section header
        Row secRow1 = sheet.createRow(rowIdx++);
        secRow1.setHeightInPoints(22);
        Cell secCell1 = secRow1.createCell(0);
        secCell1.setCellValue("COLLECTION BY FEE TYPE");
        secCell1.setCellStyle(sectionStyle);

        // Header row
        String[] feeHeaders = {"Fee Type", "Category", "Fee Amount (ETB)", "Students Paid", "Total Collected (ETB)"};
        Row feeHeaderRow = sheet.createRow(rowIdx++);
        feeHeaderRow.setHeightInPoints(24);
        for (int c = 0; c < feeHeaders.length; c++) {
            Cell cell = feeHeaderRow.createCell(c);
            cell.setCellValue(feeHeaders[c]);
            cell.setCellStyle(headerStyle);
        }

        // Data rows for Fee Types
        List<FeeTypeSummary> summaries = data.getFeeTypeSummaries();
        long sumPaidCount = 0;
        if (summaries == null || summaries.isEmpty()) {
            Row emptyRow = sheet.createRow(rowIdx++);
            emptyRow.setHeightInPoints(24);
            Cell emptyCell = emptyRow.createCell(0);
            emptyCell.setCellValue("No active fee types defined");
            emptyCell.setCellStyle(emptyStyle);
            for (int c = 1; c < 5; c++) {
                emptyRow.createCell(c).setCellStyle(emptyStyle);
            }
            sheet.addMergedRegion(new CellRangeAddress(rowIdx - 1, rowIdx - 1, 0, 4));
        } else {
            for (int i = 0; i < summaries.size(); i++) {
                FeeTypeSummary s = summaries.get(i);
                sumPaidCount += (s.getPaidCount() != null ? s.getPaidCount() : 0);
                boolean isOdd = (i % 2 == 1);
                CellStyle rStyle = isOdd ? regOdd : regEven;
                CellStyle cStyle = isOdd ? currOdd : currEven;

                Row row = sheet.createRow(rowIdx++);
                row.setHeightInPoints(20);

                // Fee Type
                Cell c0 = row.createCell(0);
                c0.setCellValue(s.getFeeTypeName());
                c0.setCellStyle(rStyle);

                // Category
                Cell c1 = row.createCell(1);
                c1.setCellValue(formatCategory(s.getFeeTypeType()));
                c1.setCellStyle(rStyle);

                // Fee Amount (ETB)
                Cell c2 = row.createCell(2);
                c2.setCellValue(s.getAmount() != null ? s.getAmount().doubleValue() : 0.0);
                c2.setCellStyle(cStyle);

                // Students Paid
                Cell c3 = row.createCell(3);
                c3.setCellValue(s.getPaidCount() != null ? s.getPaidCount() : 0);
                c3.setCellStyle(rStyle);

                // Total Collected (ETB)
                Cell c4 = row.createCell(4);
                c4.setCellValue(s.getTotalCollected() != null ? s.getTotalCollected().doubleValue() : 0.0);
                c4.setCellStyle(cStyle);
            }
        }

        // Grand total row
        Row gtRow = sheet.createRow(rowIdx++);
        gtRow.setHeightInPoints(24);
        Cell gt0 = gtRow.createCell(0);
        gt0.setCellValue("GRAND TOTAL");
        gt0.setCellStyle(totalStyle);

        Cell gt1 = gtRow.createCell(1);
        gt1.setCellValue("");
        gt1.setCellStyle(totalStyle);

        Cell gt2 = gtRow.createCell(2);
        gt2.setCellValue("");
        gt2.setCellStyle(totalStyle);

        Cell gt3 = gtRow.createCell(3);
        gt3.setCellValue(sumPaidCount);
        gt3.setCellStyle(totalStyle);

        Cell gt4 = gtRow.createCell(4);
        gt4.setCellValue(data.getGrandTotal() != null ? data.getGrandTotal().doubleValue() : 0.0);
        gt4.setCellStyle(totalCurrStyle);

        // Empty row
        sheet.createRow(rowIdx++).setHeightInPoints(14);

        // Section header: PAYMENT METHOD BREAKDOWN
        Row secRow2 = sheet.createRow(rowIdx++);
        secRow2.setHeightInPoints(22);
        Cell secCell2 = secRow2.createCell(0);
        secCell2.setCellValue("PAYMENT METHOD BREAKDOWN");
        secCell2.setCellStyle(sectionStyle);

        // Header row
        Row methodHeaderRow = sheet.createRow(rowIdx++);
        methodHeaderRow.setHeightInPoints(24);
        String[] methodHeaders = {"Method", "Count", "Total (ETB)"};
        for (int c = 0; c < 3; c++) {
            Cell cell = methodHeaderRow.createCell(c);
            cell.setCellValue(methodHeaders[c]);
            cell.setCellStyle(headerStyle);
        }

        // Group payments by method
        Map<String, List<PaymentResponse>> byMethod = (data.getPayments() != null)
                ? data.getPayments().stream().collect(Collectors.groupingBy(p -> p.getPaymentMethod() != null ? p.getPaymentMethod() : "CASH"))
                : Collections.emptyMap();

        if (byMethod.isEmpty()) {
            Row emptyRow = sheet.createRow(rowIdx++);
            emptyRow.setHeightInPoints(22);
            Cell emptyCell = emptyRow.createCell(0);
            emptyCell.setCellValue("No payments recorded");
            emptyCell.setCellStyle(emptyStyle);
            for (int c = 1; c < 3; c++) {
                emptyRow.createCell(c).setCellStyle(emptyStyle);
            }
            sheet.addMergedRegion(new CellRangeAddress(rowIdx - 1, rowIdx - 1, 0, 2));
        } else {
            int mIdx = 0;
            for (Map.Entry<String, List<PaymentResponse>> entry : byMethod.entrySet()) {
                boolean isOdd = (mIdx % 2 == 1);
                CellStyle rStyle = isOdd ? regOdd : regEven;
                CellStyle cStyle = isOdd ? currOdd : currEven;

                Row row = sheet.createRow(rowIdx++);
                row.setHeightInPoints(20);

                Cell c0 = row.createCell(0);
                c0.setCellValue(entry.getKey());
                c0.setCellStyle(rStyle);

                Cell c1 = row.createCell(1);
                c1.setCellValue(entry.getValue().size());
                c1.setCellStyle(rStyle);

                BigDecimal methodTotal = entry.getValue().stream()
                        .map(PaymentResponse::getAmount)
                        .filter(Objects::nonNull)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);

                Cell c2 = row.createCell(2);
                c2.setCellValue(methodTotal.doubleValue());
                c2.setCellStyle(cStyle);

                mIdx++;
            }
        }
    }

    // ─────────────────────────────────────────────────────────────────
    // Sheet 3: Outstanding Fees
    // ─────────────────────────────────────────────────────────────────
    private void buildOutstandingSheet(XSSFWorkbook wb, MonthlyReportData data,
                                      CellStyle titleAmberStyle, CellStyle subtitleStyle,
                                      CellStyle headerStyle, CellStyle regEven, CellStyle regOdd,
                                      CellStyle currEven, CellStyle currOdd,
                                      CellStyle emptyGreenStyle, CellStyle footerStyle, CellStyle footerCurrStyle) {
        XSSFSheet sheet = wb.createSheet("Outstanding Fees");
        sheet.setDisplayGridlines(true);

        int[] widths = {5, 25, 12, 22, 18, 30, 25};
        for (int i = 0; i < widths.length; i++) {
            sheet.setColumnWidth(i, widths[i] * 256);
        }

        int rowIdx = 0;

        // Title row (Row 0)
        Row titleRow = sheet.createRow(rowIdx++);
        titleRow.setHeightInPoints(32);
        Cell titleCell = titleRow.createCell(0);
        titleCell.setCellValue("SchoolPay — Outstanding Fees — " + data.getSchoolName() + " — " + data.getMonthName() + " " + data.getYear());
        titleCell.setCellStyle(titleAmberStyle);
        for (int c = 1; c < 7; c++) {
            titleRow.createCell(c).setCellStyle(titleAmberStyle);
        }
        sheet.addMergedRegion(new CellRangeAddress(0, 0, 0, 6));

        // Subtitle row (Row 1)
        Row subRow = sheet.createRow(rowIdx++);
        subRow.setHeightInPoints(20);
        Cell subCell = subRow.createCell(0);
        subCell.setCellValue(data.getOutstandingCount() + " students have unpaid fees for " + data.getMonthName() + " " + data.getYear());
        subCell.setCellStyle(subtitleStyle);
        for (int c = 1; c < 7; c++) {
            subRow.createCell(c).setCellStyle(subtitleStyle);
        }
        sheet.addMergedRegion(new CellRangeAddress(1, 1, 0, 6));

        // Empty row
        sheet.createRow(rowIdx++).setHeightInPoints(10);

        List<OutstandingStudent> list = data.getOutstandingStudents();
        if (list == null || list.isEmpty()) {
            Row emptyRow = sheet.createRow(rowIdx++);
            emptyRow.setHeightInPoints(28);
            Cell emptyCell = emptyRow.createCell(0);
            emptyCell.setCellValue("All active students have paid their fees for this period");
            emptyCell.setCellStyle(emptyGreenStyle);
            for (int c = 1; c < 7; c++) {
                emptyRow.createCell(c).setCellStyle(emptyGreenStyle);
            }
            sheet.addMergedRegion(new CellRangeAddress(rowIdx - 1, rowIdx - 1, 0, 6));
        } else {
            // Header row
            String[] headers = {"#", "Student Name", "Grade", "Parent Name", "Parent Phone", "Unpaid Fees", "Outstanding Amount (ETB)"};
            Row headerRow = sheet.createRow(rowIdx++);
            headerRow.setHeightInPoints(24);
            for (int c = 0; c < headers.length; c++) {
                Cell cell = headerRow.createCell(c);
                cell.setCellValue(headers[c]);
                cell.setCellStyle(headerStyle);
            }

            BigDecimal totalOutstandingAll = BigDecimal.ZERO;
            for (int i = 0; i < list.size(); i++) {
                OutstandingStudent s = list.get(i);
                if (s.getTotalOutstanding() != null) {
                    totalOutstandingAll = totalOutstandingAll.add(s.getTotalOutstanding());
                }
                boolean isOdd = (i % 2 == 1);
                CellStyle rStyle = isOdd ? regOdd : regEven;
                CellStyle cStyle = isOdd ? currOdd : currEven;

                Row row = sheet.createRow(rowIdx++);
                row.setHeightInPoints(20);

                // #
                Cell c0 = row.createCell(0);
                c0.setCellValue(i + 1);
                c0.setCellStyle(rStyle);

                // Student Name
                Cell c1 = row.createCell(1);
                c1.setCellValue(s.getStudentName() != null ? s.getStudentName() : "-");
                c1.setCellStyle(rStyle);

                // Grade
                Cell c2 = row.createCell(2);
                c2.setCellValue(s.getGrade() != null ? s.getGrade() : "-");
                c2.setCellStyle(rStyle);

                // Parent Name
                Cell c3 = row.createCell(3);
                c3.setCellValue(s.getParentName() != null ? s.getParentName() : "-");
                c3.setCellStyle(rStyle);

                // Parent Phone
                Cell c4 = row.createCell(4);
                c4.setCellValue(s.getParentPhone() != null ? s.getParentPhone() : "-");
                c4.setCellStyle(rStyle);

                // Unpaid Fees
                Cell c5 = row.createCell(5);
                c5.setCellValue(s.getUnpaidFeeTypes() != null ? String.join(", ", s.getUnpaidFeeTypes()) : "-");
                c5.setCellStyle(rStyle);

                // Outstanding Amount
                Cell c6 = row.createCell(6);
                c6.setCellValue(s.getTotalOutstanding() != null ? s.getTotalOutstanding().doubleValue() : 0.0);
                c6.setCellStyle(cStyle);
            }

            // Footer row
            Row footerRow = sheet.createRow(rowIdx++);
            footerRow.setHeightInPoints(24);
            Cell f0 = footerRow.createCell(0);
            f0.setCellValue("Total Outstanding:");
            f0.setCellStyle(footerStyle);
            for (int c = 1; c < 6; c++) {
                Cell fc = footerRow.createCell(c);
                fc.setCellValue("");
                fc.setCellStyle(footerStyle);
            }
            sheet.addMergedRegion(new CellRangeAddress(rowIdx - 1, rowIdx - 1, 0, 5));

            Cell f6 = footerRow.createCell(6);
            f6.setCellValue(totalOutstandingAll.doubleValue());
            f6.setCellStyle(footerCurrStyle);
        }
    }

    // ─────────────────────────────────────────────────────────────────
    // CellStyle Helpers
    // ─────────────────────────────────────────────────────────────────
    private CellStyle createTitleStyle(Workbook wb, int[] rgbColor, IndexedColorMap colorMap) {
        XSSFCellStyle style = (XSSFCellStyle) wb.createCellStyle();
        XSSFColor bg = new XSSFColor(new byte[]{(byte) rgbColor[0], (byte) rgbColor[1], (byte) rgbColor[2]}, colorMap);
        style.setFillForegroundColor(bg);
        style.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        Font font = wb.createFont();
        font.setBold(true);
        font.setFontHeightInPoints((short) 13);
        font.setColor(IndexedColors.WHITE.getIndex());
        style.setFont(font);
        style.setAlignment(HorizontalAlignment.LEFT);
        style.setVerticalAlignment(VerticalAlignment.CENTER);
        return style;
    }

    private CellStyle createSubtitleStyle(Workbook wb) {
        CellStyle style = wb.createCellStyle();
        Font font = wb.createFont();
        font.setItalic(true);
        font.setFontHeightInPoints((short) 9);
        font.setColor(IndexedColors.GREY_50_PERCENT.getIndex());
        style.setFont(font);
        style.setAlignment(HorizontalAlignment.LEFT);
        style.setVerticalAlignment(VerticalAlignment.CENTER);
        return style;
    }

    private CellStyle createHeaderStyle(Workbook wb, boolean isNavy, IndexedColorMap colorMap) {
        XSSFCellStyle style = (XSSFCellStyle) wb.createCellStyle();
        XSSFColor bg = isNavy
                ? new XSSFColor(new byte[]{(byte) 10, (byte) 22, (byte) 40}, colorMap)
                : new XSSFColor(new byte[]{(byte) 26, (byte) 86, (byte) 219}, colorMap);
        style.setFillForegroundColor(bg);
        style.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        Font font = wb.createFont();
        font.setBold(true);
        font.setColor(IndexedColors.WHITE.getIndex());
        font.setFontHeightInPoints((short) 10);
        style.setFont(font);
        style.setBorderBottom(BorderStyle.THIN);
        style.setAlignment(HorizontalAlignment.LEFT);
        style.setVerticalAlignment(VerticalAlignment.CENTER);
        return style;
    }

    private CellStyle createDataRowStyle(Workbook wb, boolean isOdd, boolean isCurrency, IndexedColorMap colorMap) {
        XSSFCellStyle style = (XSSFCellStyle) wb.createCellStyle();
        if (isOdd) {
            XSSFColor bg = new XSSFColor(new byte[]{(byte) 248, (byte) 250, (byte) 252}, colorMap);
            style.setFillForegroundColor(bg);
            style.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        }
        style.setBorderBottom(BorderStyle.THIN);
        style.setBorderTop(BorderStyle.THIN);
        style.setBorderLeft(BorderStyle.THIN);
        style.setBorderRight(BorderStyle.THIN);
        XSSFColor borderCol = new XSSFColor(new byte[]{(byte) 226, (byte) 232, (byte) 240}, colorMap);
        style.setBottomBorderColor(borderCol);
        style.setTopBorderColor(borderCol);
        style.setLeftBorderColor(borderCol);
        style.setRightBorderColor(borderCol);

        Font font = wb.createFont();
        font.setFontHeightInPoints((short) 10);
        style.setFont(font);
        style.setVerticalAlignment(VerticalAlignment.CENTER);

        if (isCurrency) {
            DataFormat df = wb.createDataFormat();
            style.setDataFormat(df.getFormat("#,##0.00"));
            style.setAlignment(HorizontalAlignment.RIGHT);
        } else {
            style.setAlignment(HorizontalAlignment.LEFT);
        }
        return style;
    }

    private CellStyle createSectionHeaderStyle(Workbook wb) {
        CellStyle style = wb.createCellStyle();
        Font font = wb.createFont();
        font.setBold(true);
        font.setFontHeightInPoints((short) 11);
        font.setColor(IndexedColors.GREY_80_PERCENT.getIndex());
        style.setFont(font);
        style.setAlignment(HorizontalAlignment.LEFT);
        style.setVerticalAlignment(VerticalAlignment.CENTER);
        return style;
    }

    private CellStyle createGrandTotalStyle(Workbook wb, boolean isCurrency, IndexedColorMap colorMap) {
        XSSFCellStyle style = (XSSFCellStyle) wb.createCellStyle();
        XSSFColor bg = new XSSFColor(new byte[]{(byte) 235, (byte) 245, (byte) 255}, colorMap); // Light blue accent
        style.setFillForegroundColor(bg);
        style.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        style.setBorderTop(BorderStyle.MEDIUM);
        style.setBorderBottom(BorderStyle.DOUBLE);
        Font font = wb.createFont();
        font.setBold(true);
        font.setFontHeightInPoints((short) 10);
        style.setFont(font);
        style.setVerticalAlignment(VerticalAlignment.CENTER);

        if (isCurrency) {
            DataFormat df = wb.createDataFormat();
            style.setDataFormat(df.getFormat("#,##0.00"));
            style.setAlignment(HorizontalAlignment.RIGHT);
        } else {
            style.setAlignment(HorizontalAlignment.LEFT);
        }
        return style;
    }

    private CellStyle createEmptyStateStyle(Workbook wb, boolean isGreen) {
        CellStyle style = wb.createCellStyle();
        Font font = wb.createFont();
        if (isGreen) {
            font.setBold(true);
            font.setColor(IndexedColors.GREEN.getIndex());
        } else {
            font.setItalic(true);
            font.setColor(IndexedColors.GREY_50_PERCENT.getIndex());
        }
        font.setFontHeightInPoints((short) 10);
        style.setFont(font);
        style.setAlignment(HorizontalAlignment.CENTER);
        style.setVerticalAlignment(VerticalAlignment.CENTER);
        return style;
    }

    private String formatCategory(String type) {
        if (type == null) return "Tuition";
        if ("TUITION".equalsIgnoreCase(type)) return "Tuition";
        if ("BUS".equalsIgnoreCase(type)) return "Bus";
        return type.substring(0, 1).toUpperCase() + type.substring(1).toLowerCase();
    }

    private String formatPaidAt(LocalDateTime dt) {
        if (dt == null) return "-";
        return dt.format(DateTimeFormatter.ofPattern("MMM d, yyyy h:mm a"));
    }

    private String formatAmount(BigDecimal amount) {
        if (amount == null) return "0.00";
        NumberFormat nf = NumberFormat.getNumberInstance(Locale.US);
        nf.setMinimumFractionDigits(2);
        nf.setMaximumFractionDigits(2);
        return nf.format(amount);
    }

    private void buildHeaderBlock(XSSFSheet sheet, String schoolName, String title, String subtitle,
                                  XSSFWorkbook wb, IndexedColorMap colorMap, int colSpan) {
        CellStyle titleStyle = createTitleStyle(wb, new int[]{10, 22, 40}, colorMap);
        CellStyle subStyle = createSubtitleStyle(wb);

        Row r0 = sheet.createRow(0);
        r0.setHeightInPoints(18);
        Cell c00 = r0.createCell(0);
        c00.setCellValue("SchoolPay — " + schoolName);
        c00.setCellStyle(subStyle);

        Row r1 = sheet.createRow(1);
        r1.setHeightInPoints(28);
        Cell c10 = r1.createCell(0);
        c10.setCellValue(title);
        c10.setCellStyle(titleStyle);
        for (int c = 1; c < colSpan; c++) {
            r1.createCell(c).setCellStyle(titleStyle);
        }
        if (colSpan > 1) {
            sheet.addMergedRegion(new CellRangeAddress(1, 1, 0, colSpan - 1));
        }

        Row r2 = sheet.createRow(2);
        r2.setHeightInPoints(18);
        Cell c20 = r2.createCell(0);
        c20.setCellValue(subtitle);
        c20.setCellStyle(subStyle);
        for (int c = 1; c < colSpan; c++) {
            r2.createCell(c).setCellStyle(subStyle);
        }
        if (colSpan > 1) {
            sheet.addMergedRegion(new CellRangeAddress(2, 2, 0, colSpan - 1));
        }

        sheet.createRow(3).setHeightInPoints(8);
    }

    private void buildTableHeader(XSSFSheet sheet, int rowNum, String[] headers, CellStyle headerStyle) {
        Row row = sheet.createRow(rowNum);
        row.setHeightInPoints(24);
        for (int c = 0; c < headers.length; c++) {
            Cell cell = row.createCell(c);
            cell.setCellValue(headers[c]);
            cell.setCellStyle(headerStyle);
        }
    }

    private CellStyle createTotalLabelStyle(Workbook wb, IndexedColorMap colorMap) {
        return createGrandTotalStyle(wb, false, colorMap);
    }

    private CellStyle createTotalValueStyle(Workbook wb, IndexedColorMap colorMap) {
        return createGrandTotalStyle(wb, true, colorMap);
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // 1. ANNUAL PAYMENT REPORT
    // ─────────────────────────────────────────────────────────────────────────────
    public byte[] generateAnnualReport(Long schoolId, Integer year, String format) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        List<Payment> yearPayments = paymentRepository.findBySchoolIdAndYear(schoolId, year).stream()
                .filter(p -> "PAID".equalsIgnoreCase(p.getStatus()))
                .sorted(Comparator.comparing(Payment::getMonth, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(Payment::getPaidAt, Comparator.nullsLast(Comparator.naturalOrder())))
                .collect(Collectors.toList());

        if ("pdf".equalsIgnoreCase(format)) {
            return buildAnnualReportPdf(school, year, yearPayments);
        } else {
            return buildAnnualReportExcel(school, year, yearPayments);
        }
    }

    private byte[] buildAnnualReportPdf(School school, Integer year, List<Payment> payments) {
        try {
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            Document document = new Document(PageSize.A4, 30, 30, 30, 30);
            PdfWriter.getInstance(document, baos);
            document.open();

            float usableWidth = PageSize.A4.getWidth() - 60;
            document.add(pdfBuilder.createHeaderBand(
                    school.getName(), "Annual Payment Report", "Academic Year " + year, usableWidth));
            document.add(new Paragraph(" "));

            // Section 1: Monthly Breakdown
            Paragraph p1 = new Paragraph("1. Monthly Collection Breakdown", pdfBuilder.boldFont());
            p1.setSpacingBefore(5);
            p1.setSpacingAfter(4);
            document.add(p1);

            String[] monthHeaders = {"Month", "Payments Count", "Total Collected (ETB)"};
            float[] monthWidths = {2f, 1.5f, 2f};
            PdfPTable monthTable = pdfBuilder.createDataTable(monthHeaders, monthWidths);

            BigDecimal grandTotal = BigDecimal.ZERO;
            long totalCount = 0;

            for (int m = 1; m <= 12; m++) {
                final int mNum = m;
                List<Payment> mPayments = payments.stream()
                        .filter(p -> p.getMonth() != null && p.getMonth() == mNum)
                        .collect(Collectors.toList());

                BigDecimal mCollected = mPayments.stream()
                        .map(Payment::getAmount)
                        .filter(Objects::nonNull)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);

                grandTotal = grandTotal.add(mCollected);
                totalCount += mPayments.size();

                String mName = Month.of(mNum).getDisplayName(TextStyle.FULL, Locale.ENGLISH);
                pdfBuilder.addDataRow(monthTable, new String[]{
                        mName,
                        String.valueOf(mPayments.size()),
                        "ETB " + formatAmount(mCollected)
                }, m - 1);
            }

            pdfBuilder.addTotalRow(monthTable, "Full Year Grand Total (" + totalCount + " payments)",
                    "ETB " + formatAmount(grandTotal), 3);
            document.add(monthTable);

            // Section 2: Fee Type Summary
            Paragraph p2 = new Paragraph("2. Fee Type Summary", pdfBuilder.boldFont());
            p2.setSpacingBefore(12);
            p2.setSpacingAfter(4);
            document.add(p2);

            String[] feeHeaders = {"Fee Type", "Category", "Payments Count", "Total Collected (ETB)"};
            float[] feeWidths = {2.5f, 1.5f, 1.5f, 2f};
            PdfPTable feeTable = pdfBuilder.createDataTable(feeHeaders, feeWidths);

            Map<Long, List<Payment>> byFeeType = payments.stream()
                    .filter(p -> p.getFeeType() != null)
                    .collect(Collectors.groupingBy(p -> p.getFeeType().getId()));

            int feeRowIdx = 0;
            for (Map.Entry<Long, List<Payment>> entry : byFeeType.entrySet()) {
                FeeType ft = entry.getValue().get(0).getFeeType();
                String name = ft != null ? ft.getName() : "Fee Type #" + entry.getKey();
                String category = ft != null && ft.getType() != null ? ft.getType() : "TUITION";
                BigDecimal collected = entry.getValue().stream()
                        .map(Payment::getAmount)
                        .filter(Objects::nonNull)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);

                pdfBuilder.addDataRow(feeTable, new String[]{
                        name,
                        formatCategory(category),
                        String.valueOf(entry.getValue().size()),
                        "ETB " + formatAmount(collected)
                }, feeRowIdx++);
            }

            pdfBuilder.addTotalRow(feeTable, "Total All Fee Types", "ETB " + formatAmount(grandTotal), 4);
            document.add(feeTable);

            document.close();
            return baos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate Annual Report PDF: " + e.getMessage(), e);
        }
    }

    private byte[] buildAnnualReportExcel(School school, Integer year, List<Payment> payments) {
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            IndexedColorMap colorMap = wb.getStylesSource().getIndexedColors();
            CellStyle headerNavy = createHeaderStyle(wb, true, colorMap);
            CellStyle regEven = createDataRowStyle(wb, false, false, colorMap);
            CellStyle regOdd = createDataRowStyle(wb, true, false, colorMap);
            CellStyle currEven = createDataRowStyle(wb, false, true, colorMap);
            CellStyle currOdd = createDataRowStyle(wb, true, true, colorMap);
            CellStyle totalLabel = createTotalLabelStyle(wb, colorMap);
            CellStyle totalValue = createTotalValueStyle(wb, colorMap);

            // ── SHEET 1: All Payments ───────────────────────────────────────────
            XSSFSheet sheet1 = wb.createSheet("All Payments");
            sheet1.setDisplayGridlines(true);
            buildHeaderBlock(sheet1, school.getName(), "Annual Payment Detail Report",
                    "Academic Year " + year + " · " + payments.size() + " Total Payments", wb, colorMap, 10);

            String[] s1Headers = {"#", "Receipt No", "Student Name", "Grade", "Fee Type", "Category", "Amount (ETB)", "Method", "Month", "Paid At"};
            buildTableHeader(sheet1, 4, s1Headers, headerNavy);

            int rIdx = 5;
            BigDecimal grandTotal = BigDecimal.ZERO;
            for (int i = 0; i < payments.size(); i++) {
                Payment p = payments.get(i);
                boolean isOdd = (i % 2 == 1);
                CellStyle rStyle = isOdd ? regOdd : regEven;
                CellStyle cStyle = isOdd ? currOdd : currEven;

                Row row = sheet1.createRow(rIdx++);
                row.setHeightInPoints(20);

                row.createCell(0).setCellValue(i + 1);
                row.getCell(0).setCellStyle(rStyle);

                String rNo = String.format("SP-%d-%06d", p.getYear() != null ? p.getYear() : year, p.getId());
                row.createCell(1).setCellValue(rNo);
                row.getCell(1).setCellStyle(rStyle);

                row.createCell(2).setCellValue(p.getStudent() != null ? p.getStudent().getFullName() : "-");
                row.getCell(2).setCellStyle(rStyle);

                row.createCell(3).setCellValue(p.getStudent() != null ? p.getStudent().getGrade() : "-");
                row.getCell(3).setCellStyle(rStyle);

                row.createCell(4).setCellValue(p.getFeeType() != null ? p.getFeeType().getName() : "-");
                row.getCell(4).setCellStyle(rStyle);

                row.createCell(5).setCellValue(p.getFeeType() != null ? formatCategory(p.getFeeType().getType()) : "-");
                row.getCell(5).setCellStyle(rStyle);

                BigDecimal amt = p.getAmount() != null ? p.getAmount() : BigDecimal.ZERO;
                grandTotal = grandTotal.add(amt);
                row.createCell(6).setCellValue(amt.doubleValue());
                row.getCell(6).setCellStyle(cStyle);

                row.createCell(7).setCellValue(p.getPaymentMethod() != null ? p.getPaymentMethod() : "CASH");
                row.getCell(7).setCellStyle(rStyle);

                String mName = p.getMonth() != null ? Month.of(p.getMonth()).getDisplayName(TextStyle.SHORT, Locale.ENGLISH) : "-";
                row.createCell(8).setCellValue(mName);
                row.getCell(8).setCellStyle(rStyle);

                row.createCell(9).setCellValue(formatPaidAt(p.getPaidAt()));
                row.getCell(9).setCellStyle(rStyle);
            }

            // Sheet 1 Total row
            Row s1Total = sheet1.createRow(rIdx);
            s1Total.setHeightInPoints(22);
            for (int col = 0; col < 6; col++) {
                Cell c = s1Total.createCell(col);
                c.setCellStyle(totalLabel);
                if (col == 0) c.setCellValue("Grand Total (" + payments.size() + " payments)");
            }
            sheet1.addMergedRegion(new CellRangeAddress(rIdx, rIdx, 0, 5));
            Cell s1TotalVal = s1Total.createCell(6);
            s1TotalVal.setCellValue(grandTotal.doubleValue());
            s1TotalVal.setCellStyle(totalValue);
            for (int col = 7; col < 10; col++) {
                Cell c = s1Total.createCell(col);
                c.setCellStyle(totalLabel);
            }

            // ── SHEET 2: Monthly Summary ────────────────────────────────────────
            XSSFSheet sheet2 = wb.createSheet("Monthly Summary");
            sheet2.setDisplayGridlines(true);
            buildHeaderBlock(sheet2, school.getName(), "Monthly Collection Summary",
                    "Academic Year " + year + " · 12 Months Breakdown", wb, colorMap, 3);

            String[] s2Headers = {"Month", "Payments Count", "Total Collected (ETB)"};
            buildTableHeader(sheet2, 4, s2Headers, headerNavy);

            int rIdx2 = 5;
            for (int m = 1; m <= 12; m++) {
                final int mNum = m;
                List<Payment> mPayments = payments.stream()
                        .filter(p -> p.getMonth() != null && p.getMonth() == mNum)
                        .collect(Collectors.toList());

                BigDecimal mCollected = mPayments.stream()
                        .map(Payment::getAmount)
                        .filter(Objects::nonNull)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);

                boolean isOdd = (m % 2 == 1);
                CellStyle rStyle = isOdd ? regOdd : regEven;
                CellStyle cStyle = isOdd ? currOdd : currEven;

                Row row = sheet2.createRow(rIdx2++);
                row.setHeightInPoints(20);

                row.createCell(0).setCellValue(Month.of(mNum).getDisplayName(TextStyle.FULL, Locale.ENGLISH));
                row.getCell(0).setCellStyle(rStyle);

                row.createCell(1).setCellValue(mPayments.size());
                row.getCell(1).setCellStyle(rStyle);

                row.createCell(2).setCellValue(mCollected.doubleValue());
                row.getCell(2).setCellStyle(cStyle);
            }

            Row s2Total = sheet2.createRow(rIdx2);
            s2Total.setHeightInPoints(22);
            Cell s2Label = s2Total.createCell(0);
            s2Label.setCellValue("Full Year Total");
            s2Label.setCellStyle(totalLabel);
            Cell s2Count = s2Total.createCell(1);
            s2Count.setCellValue(payments.size());
            s2Count.setCellStyle(totalLabel);
            Cell s2Val = s2Total.createCell(2);
            s2Val.setCellValue(grandTotal.doubleValue());
            s2Val.setCellStyle(totalValue);

            // ── SHEET 3: Fee Type Summary ───────────────────────────────────────
            XSSFSheet sheet3 = wb.createSheet("Fee Type Summary");
            sheet3.setDisplayGridlines(true);
            buildHeaderBlock(sheet3, school.getName(), "Fee Type Collection Summary",
                    "Academic Year " + year + " · Revenue by Fee Type", wb, colorMap, 4);

            String[] s3Headers = {"Fee Type", "Category", "Payments Count", "Total Collected (ETB)"};
            buildTableHeader(sheet3, 4, s3Headers, headerNavy);

            int rIdx3 = 5;
            Map<Long, List<Payment>> byFeeType = payments.stream()
                    .filter(p -> p.getFeeType() != null)
                    .collect(Collectors.groupingBy(p -> p.getFeeType().getId()));

            int feeIdx = 0;
            for (Map.Entry<Long, List<Payment>> entry : byFeeType.entrySet()) {
                FeeType ft = entry.getValue().get(0).getFeeType();
                String name = ft != null ? ft.getName() : "Fee Type #" + entry.getKey();
                String category = ft != null && ft.getType() != null ? ft.getType() : "TUITION";
                BigDecimal collected = entry.getValue().stream()
                        .map(Payment::getAmount)
                        .filter(Objects::nonNull)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);

                boolean isOdd = (feeIdx % 2 == 1);
                CellStyle rStyle = isOdd ? regOdd : regEven;
                CellStyle cStyle = isOdd ? currOdd : currEven;

                Row row = sheet3.createRow(rIdx3++);
                row.setHeightInPoints(20);

                row.createCell(0).setCellValue(name);
                row.getCell(0).setCellStyle(rStyle);

                row.createCell(1).setCellValue(formatCategory(category));
                row.getCell(1).setCellStyle(rStyle);

                row.createCell(2).setCellValue(entry.getValue().size());
                row.getCell(2).setCellStyle(rStyle);

                row.createCell(3).setCellValue(collected.doubleValue());
                row.getCell(3).setCellStyle(cStyle);
                feeIdx++;
            }

            Row s3Total = sheet3.createRow(rIdx3);
            s3Total.setHeightInPoints(22);
            for (int col = 0; col < 3; col++) {
                Cell c = s3Total.createCell(col);
                c.setCellStyle(totalLabel);
                if (col == 0) c.setCellValue("Total All Fee Types");
            }
            sheet3.addMergedRegion(new CellRangeAddress(rIdx3, rIdx3, 0, 2));
            Cell s3Val = s3Total.createCell(3);
            s3Val.setCellValue(grandTotal.doubleValue());
            s3Val.setCellStyle(totalValue);

            // Auto-size columns
            for (int i = 0; i < 10; i++) sheet1.autoSizeColumn(i);
            for (int i = 0; i < 3; i++) sheet2.autoSizeColumn(i);
            for (int i = 0; i < 4; i++) sheet3.autoSizeColumn(i);

            wb.write(baos);
            return baos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate Annual Report Excel: " + e.getMessage(), e);
        }
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // 2. STUDENT LEDGER REPORT
    // ─────────────────────────────────────────────────────────────────────────────
    public byte[] generateStudentLedger(Long studentId, Long schoolId, String format) {
        Student student = studentRepository.findByIdAndSchoolId(studentId, schoolId)
                .orElseThrow(() -> new TenantAccessException("Student not found or access denied"));

        School school = student.getSchool();
        List<Payment> studentPayments = paymentRepository.findByStudentId(studentId).stream()
                .filter(p -> "PAID".equalsIgnoreCase(p.getStatus()))
                .sorted(Comparator.comparing(Payment::getYear, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(Payment::getMonth, Comparator.nullsLast(Comparator.reverseOrder())))
                .collect(Collectors.toList());

        if ("pdf".equalsIgnoreCase(format)) {
            return buildStudentLedgerPdf(school, student, studentPayments);
        } else {
            return buildStudentLedgerExcel(school, student, studentPayments);
        }
    }

    private byte[] buildStudentLedgerPdf(School school, Student student, List<Payment> payments) {
        try {
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            Document document = new Document(PageSize.A4, 30, 30, 30, 30);
            PdfWriter.getInstance(document, baos);
            document.open();

            float usableWidth = PageSize.A4.getWidth() - 60;
            document.add(pdfBuilder.createHeaderBand(
                    school != null ? school.getName() : "SchoolPay",
                    "Student Payment Ledger",
                    student.getFullName() + " · Grade " + student.getGrade(),
                    usableWidth));
            document.add(new Paragraph(" "));

            // Student profile meta table
            PdfPTable metaTable = new PdfPTable(2);
            metaTable.setWidthPercentage(100);
            metaTable.setWidths(new float[]{1f, 1f});

            BigDecimal totalPaid = payments.stream()
                    .map(Payment::getAmount)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            PdfPCell c1 = new PdfPCell();
            c1.setBorder(Rectangle.NO_BORDER);
            c1.addElement(new Paragraph("Student: " + student.getFullName(), pdfBuilder.boldFont()));
            c1.addElement(new Paragraph("Grade: " + student.getGrade(), pdfBuilder.bodyFont()));
            c1.addElement(new Paragraph("Bus Enrolled: " + (Boolean.TRUE.equals(student.getHasBus()) ? "Yes" : "No"), pdfBuilder.bodyFont()));
            metaTable.addCell(c1);

            PdfPCell c2 = new PdfPCell();
            c2.setBorder(Rectangle.NO_BORDER);
            c2.addElement(new Paragraph("Parent: " + student.getParentName(), pdfBuilder.boldFont()));
            c2.addElement(new Paragraph("Phone: " + student.getParentPhone(), pdfBuilder.bodyFont()));
            c2.addElement(new Paragraph("Total Paid All Time: ETB " + formatAmount(totalPaid), pdfBuilder.boldFont()));
            metaTable.addCell(c2);

            document.add(metaTable);
            document.add(new Paragraph(" "));

            Paragraph histTitle = new Paragraph("Payment History (" + payments.size() + " transactions)", pdfBuilder.boldFont());
            histTitle.setSpacingBefore(5);
            histTitle.setSpacingAfter(4);
            document.add(histTitle);

            String[] headers = {"Receipt No", "Fee Type", "Period", "Method", "Paid At", "Amount (ETB)"};
            float[] widths = {2f, 2.5f, 1.5f, 1.5f, 2f, 2f};
            PdfPTable table = pdfBuilder.createDataTable(headers, widths);

            for (int i = 0; i < payments.size(); i++) {
                Payment p = payments.get(i);
                String rNo = String.format("SP-%d-%06d", p.getYear() != null ? p.getYear() : 2025, p.getId());
                String feeName = p.getFeeType() != null ? p.getFeeType().getName() : "-";
                String period = (p.getMonth() != null ? Month.of(p.getMonth()).getDisplayName(TextStyle.SHORT, Locale.ENGLISH) : "")
                        + " " + (p.getYear() != null ? p.getYear() : "");
                String method = p.getPaymentMethod() != null ? p.getPaymentMethod() : "CASH";
                String paidAt = formatPaidAt(p.getPaidAt());
                String amt = "ETB " + formatAmount(p.getAmount());

                pdfBuilder.addDataRow(table, new String[]{rNo, feeName, period, method, paidAt, amt}, i);
            }

            pdfBuilder.addTotalRow(table, "Total Paid All Time", "ETB " + formatAmount(totalPaid), 6);
            document.add(table);

            document.close();
            return baos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate Student Ledger PDF: " + e.getMessage(), e);
        }
    }

    private byte[] buildStudentLedgerExcel(School school, Student student, List<Payment> payments) {
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            IndexedColorMap colorMap = wb.getStylesSource().getIndexedColors();
            CellStyle headerNavy = createHeaderStyle(wb, true, colorMap);
            CellStyle regEven = createDataRowStyle(wb, false, false, colorMap);
            CellStyle regOdd = createDataRowStyle(wb, true, false, colorMap);
            CellStyle currEven = createDataRowStyle(wb, false, true, colorMap);
            CellStyle currOdd = createDataRowStyle(wb, true, true, colorMap);
            CellStyle totalLabel = createTotalLabelStyle(wb, colorMap);
            CellStyle totalValue = createTotalValueStyle(wb, colorMap);

            BigDecimal totalPaid = payments.stream()
                    .map(Payment::getAmount)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            // ── SHEET 1: Payment History ────────────────────────────────────────
            XSSFSheet sheet1 = wb.createSheet("Payment History");
            sheet1.setDisplayGridlines(true);
            buildHeaderBlock(sheet1, school != null ? school.getName() : "SchoolPay",
                    "Student Payment Ledger: " + student.getFullName(),
                    "Grade: " + student.getGrade() + " · Parent: " + student.getParentName() + " (" + student.getParentPhone() + ")",
                    wb, colorMap, 8);

            String[] s1Headers = {"#", "Receipt No", "Fee Type", "Month", "Year", "Amount (ETB)", "Method", "Paid At"};
            buildTableHeader(sheet1, 4, s1Headers, headerNavy);

            int rIdx = 5;
            for (int i = 0; i < payments.size(); i++) {
                Payment p = payments.get(i);
                boolean isOdd = (i % 2 == 1);
                CellStyle rStyle = isOdd ? regOdd : regEven;
                CellStyle cStyle = isOdd ? currOdd : currEven;

                Row row = sheet1.createRow(rIdx++);
                row.setHeightInPoints(20);

                row.createCell(0).setCellValue(i + 1);
                row.getCell(0).setCellStyle(rStyle);

                String rNo = String.format("SP-%d-%06d", p.getYear() != null ? p.getYear() : 2025, p.getId());
                row.createCell(1).setCellValue(rNo);
                row.getCell(1).setCellStyle(rStyle);

                row.createCell(2).setCellValue(p.getFeeType() != null ? p.getFeeType().getName() : "-");
                row.getCell(2).setCellStyle(rStyle);

                String mName = p.getMonth() != null ? Month.of(p.getMonth()).getDisplayName(TextStyle.SHORT, Locale.ENGLISH) : "-";
                row.createCell(3).setCellValue(mName);
                row.getCell(3).setCellStyle(rStyle);

                row.createCell(4).setCellValue(p.getYear() != null ? p.getYear() : 0);
                row.getCell(4).setCellStyle(rStyle);

                BigDecimal amt = p.getAmount() != null ? p.getAmount() : BigDecimal.ZERO;
                row.createCell(5).setCellValue(amt.doubleValue());
                row.getCell(5).setCellStyle(cStyle);

                row.createCell(6).setCellValue(p.getPaymentMethod() != null ? p.getPaymentMethod() : "CASH");
                row.getCell(6).setCellStyle(rStyle);

                row.createCell(7).setCellValue(formatPaidAt(p.getPaidAt()));
                row.getCell(7).setCellStyle(rStyle);
            }

            Row s1Total = sheet1.createRow(rIdx);
            s1Total.setHeightInPoints(22);
            for (int col = 0; col < 5; col++) {
                Cell c = s1Total.createCell(col);
                c.setCellStyle(totalLabel);
                if (col == 0) c.setCellValue("Total Paid All Time (" + payments.size() + " payments)");
            }
            sheet1.addMergedRegion(new CellRangeAddress(rIdx, rIdx, 0, 4));
            Cell s1TotalVal = s1Total.createCell(5);
            s1TotalVal.setCellValue(totalPaid.doubleValue());
            s1TotalVal.setCellStyle(totalValue);
            for (int col = 6; col < 8; col++) {
                Cell c = s1Total.createCell(col);
                c.setCellStyle(totalLabel);
            }

            // ── SHEET 2: Summary ────────────────────────────────────────────────
            XSSFSheet sheet2 = wb.createSheet("Summary");
            sheet2.setDisplayGridlines(true);
            buildHeaderBlock(sheet2, school != null ? school.getName() : "SchoolPay",
                    "Student Ledger Summary: " + student.getFullName(),
                    "Total Lifetime Contributions", wb, colorMap, 3);

            String[] s2Headers = {"Fee Type", "Payments Count", "Total Paid (ETB)"};
            buildTableHeader(sheet2, 4, s2Headers, headerNavy);

            int rIdx2 = 5;
            Map<Long, List<Payment>> byFee = payments.stream()
                    .filter(p -> p.getFeeType() != null)
                    .collect(Collectors.groupingBy(p -> p.getFeeType().getId()));

            int feeIdx = 0;
            for (Map.Entry<Long, List<Payment>> entry : byFee.entrySet()) {
                FeeType ft = entry.getValue().get(0).getFeeType();
                String name = ft != null ? ft.getName() : "Fee Type #" + entry.getKey();
                BigDecimal collected = entry.getValue().stream()
                        .map(Payment::getAmount)
                        .filter(Objects::nonNull)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);

                boolean isOdd = (feeIdx % 2 == 1);
                CellStyle rStyle = isOdd ? regOdd : regEven;
                CellStyle cStyle = isOdd ? currOdd : currEven;

                Row row = sheet2.createRow(rIdx2++);
                row.setHeightInPoints(20);

                row.createCell(0).setCellValue(name);
                row.getCell(0).setCellStyle(rStyle);

                row.createCell(1).setCellValue(entry.getValue().size());
                row.getCell(1).setCellStyle(rStyle);

                row.createCell(2).setCellValue(collected.doubleValue());
                row.getCell(2).setCellStyle(cStyle);
                feeIdx++;
            }

            Row s2Total = sheet2.createRow(rIdx2);
            s2Total.setHeightInPoints(22);
            Cell s2Label = s2Total.createCell(0);
            s2Label.setCellValue("Total Paid All Time");
            s2Label.setCellStyle(totalLabel);
            Cell s2Count = s2Total.createCell(1);
            s2Count.setCellValue(payments.size());
            s2Count.setCellStyle(totalLabel);
            Cell s2Val = s2Total.createCell(2);
            s2Val.setCellValue(totalPaid.doubleValue());
            s2Val.setCellStyle(totalValue);

            for (int i = 0; i < 8; i++) sheet1.autoSizeColumn(i);
            for (int i = 0; i < 3; i++) sheet2.autoSizeColumn(i);

            wb.write(baos);
            return baos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate Student Ledger Excel: " + e.getMessage(), e);
        }
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // 3. OUTSTANDING FEES REPORT
    // ─────────────────────────────────────────────────────────────────────────────
    public byte[] generateOutstandingFeesReport(Long schoolId, Integer month, Integer year, String format) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        List<Student> activeStudents = studentRepository.findBySchoolIdAndIsActiveTrue(schoolId);
        List<FeeType> activeFeeTypes = feeTypeRepository.findBySchoolIdAndIsActiveTrue(schoolId);
        List<Payment> monthPayments = paymentRepository.findBySchoolIdAndMonthAndYear(schoolId, month, year).stream()
                .filter(p -> "PAID".equalsIgnoreCase(p.getStatus()))
                .collect(Collectors.toList());

        List<OutstandingItem> outstandingList = new ArrayList<>();
        BigDecimal totalOutstanding = BigDecimal.ZERO;

        if (feeApplicabilityService != null && studentChargeRepository != null) {
            List<com.schoolpay.model.StudentCharge> charges = studentChargeRepository.findBySchoolIdAndMonthAndYear(schoolId, month, year);
            Map<Long, Map<Long, com.schoolpay.model.StudentCharge>> chargesByStudentAndFee = charges.stream()
                    .filter(c -> c.getStudent() != null && c.getFeeType() != null)
                    .collect(Collectors.groupingBy(
                            c -> c.getStudent().getId(),
                            Collectors.toMap(c -> c.getFeeType().getId(), c -> c, (a, b) -> a)
                    ));

            for (Student st : activeStudents) {
                List<FeeType> relevantFees = feeApplicabilityService.getApplicableFeeTypes(st, activeFeeTypes);
                Map<Long, com.schoolpay.model.StudentCharge> studentCharges = chargesByStudentAndFee.getOrDefault(st.getId(), Collections.emptyMap());

                for (FeeType ft : relevantFees) {
                    com.schoolpay.model.StudentCharge sc = studentCharges.get(ft.getId());
                    boolean isPaid = (sc != null && com.schoolpay.model.ChargeStatus.PAID.equals(sc.getStatus()))
                            || (sc == null && monthPayments.stream().anyMatch(
                                    p -> p.getStudent() != null && p.getStudent().getId().equals(st.getId())
                                            && p.getFeeType() != null && p.getFeeType().getId().equals(ft.getId())));

                    if (!isPaid) {
                        BigDecimal due = sc != null ? sc.getAmountDue() : (ft.getAmount() != null ? ft.getAmount() : BigDecimal.ZERO);
                        BigDecimal paid = sc != null && sc.getAmountPaid() != null ? sc.getAmountPaid() : BigDecimal.ZERO;
                        BigDecimal balance = sc != null ? sc.getOutstandingAmount() : due;
                        String status = (sc != null && com.schoolpay.model.ChargeStatus.PARTIAL.equals(sc.getStatus())) ? "PARTIAL" : "UNPAID";
                        totalOutstanding = totalOutstanding.add(balance);
                        outstandingList.add(new OutstandingItem(
                                st.getFullName(),
                                st.getGrade(),
                                st.getParentName(),
                                st.getParentPhone(),
                                ft.getName(),
                                due,
                                paid,
                                balance,
                                status,
                                "Overdue"
                        ));
                    }
                }
            }
        } else {
            for (Student st : activeStudents) {
                boolean hasBus = Boolean.TRUE.equals(st.getHasBus());
                List<FeeType> relevantFees = activeFeeTypes.stream()
                        .filter(ft -> hasBus || !"BUS".equalsIgnoreCase(ft.getType()))
                        .collect(Collectors.toList());

                for (FeeType ft : relevantFees) {
                    boolean isPaid = monthPayments.stream().anyMatch(p ->
                            p.getStudent() != null && st.getId().equals(p.getStudent().getId())
                                    && p.getFeeType() != null && ft.getId().equals(p.getFeeType().getId())
                    );

                    if (!isPaid) {
                        BigDecimal due = ft.getAmount() != null ? ft.getAmount() : BigDecimal.ZERO;
                        totalOutstanding = totalOutstanding.add(due);
                        outstandingList.add(new OutstandingItem(
                                st.getFullName(),
                                st.getGrade(),
                                st.getParentName(),
                                st.getParentPhone(),
                                ft.getName(),
                                due,
                                "UNPAID",
                                "Overdue"
                        ));
                    }
                }
            }
        }

        if ("pdf".equalsIgnoreCase(format)) {
            return buildOutstandingReportPdf(school, month, year, outstandingList, totalOutstanding);
        } else {
            return buildOutstandingReportExcel(school, month, year, outstandingList, totalOutstanding);
        }
    }

    private static class OutstandingItem {
        final String studentName;
        final String grade;
        final String parentName;
        final String parentPhone;
        final String feeTypeName;
        final BigDecimal amountDue;
        final BigDecimal amountPaid;
        final BigDecimal balance;
        final String status;
        final String daysOverdue;

        OutstandingItem(String studentName, String grade, String parentName, String parentPhone,
                        String feeTypeName, BigDecimal amountDue, BigDecimal amountPaid, BigDecimal balance,
                        String status, String daysOverdue) {
            this.studentName = studentName;
            this.grade = grade;
            this.parentName = parentName;
            this.parentPhone = parentPhone;
            this.feeTypeName = feeTypeName;
            this.amountDue = amountDue;
            this.amountPaid = amountPaid;
            this.balance = balance;
            this.status = status;
            this.daysOverdue = daysOverdue;
        }

        OutstandingItem(String studentName, String grade, String parentName, String parentPhone,
                        String feeTypeName, BigDecimal amountDue, String status, String daysOverdue) {
            this(studentName, grade, parentName, parentPhone, feeTypeName, amountDue, BigDecimal.ZERO, amountDue, status, daysOverdue);
        }
    }

    private byte[] buildOutstandingReportPdf(School school, Integer month, Integer year,
                                             List<OutstandingItem> list, BigDecimal totalOutstanding) {
        try {
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            Document document = new Document(PageSize.A4, 30, 30, 30, 30);
            PdfWriter.getInstance(document, baos);
            document.open();

            float usableWidth = PageSize.A4.getWidth() - 60;
            CalendarType calType = CalendarType.ETHIOPIAN;
            String monthName = EthiopianCalendarUtil.getMonthName(month, calType, "en");

            document.add(pdfBuilder.createHeaderBand(
                    school.getName(), "Outstanding Fees Report", monthName + " " + year, usableWidth));
            document.add(new Paragraph(" "));

            // Summary banner
            long distinctStudents = list.stream().map(i -> i.studentName).distinct().count();
            Paragraph summaryP = new Paragraph(
                    String.format("%d Pending Fees across %d Students · Total Outstanding: ETB %s",
                            list.size(), distinctStudents, formatAmount(totalOutstanding)),
                    pdfBuilder.boldFont());
            summaryP.setSpacingBefore(4);
            summaryP.setSpacingAfter(8);
            document.add(summaryP);

            String[] headers = {"Student Name", "Grade", "Parent Phone", "Fee Type", "Due (ETB)", "Paid (ETB)", "Balance (ETB)", "Status"};
            float[] widths = {2.2f, 1f, 1.8f, 2f, 1.3f, 1.3f, 1.3f, 1.1f};
            PdfPTable table = pdfBuilder.createDataTable(headers, widths);

            for (int i = 0; i < list.size(); i++) {
                OutstandingItem item = list.get(i);
                pdfBuilder.addDataRow(table, new String[]{
                        item.studentName,
                        item.grade,
                        item.parentPhone,
                        item.feeTypeName,
                        "ETB " + formatAmount(item.amountDue),
                        "ETB " + formatAmount(item.amountPaid),
                        "ETB " + formatAmount(item.balance),
                        item.status
                }, i);
            }

            pdfBuilder.addTotalRow(table, "Total Outstanding Fees", "ETB " + formatAmount(totalOutstanding), 8);
            document.add(table);

            document.close();
            return baos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate Outstanding Fees PDF: " + e.getMessage(), e);
        }
    }

    private byte[] buildOutstandingReportExcel(School school, Integer month, Integer year,
                                               List<OutstandingItem> list, BigDecimal totalOutstanding) {
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            IndexedColorMap colorMap = wb.getStylesSource().getIndexedColors();
            CellStyle headerNavy = createHeaderStyle(wb, true, colorMap);
            CellStyle regEven = createDataRowStyle(wb, false, false, colorMap);
            CellStyle regOdd = createDataRowStyle(wb, true, false, colorMap);
            CellStyle currEven = createDataRowStyle(wb, false, true, colorMap);
            CellStyle currOdd = createDataRowStyle(wb, true, true, colorMap);
            CellStyle totalLabel = createTotalLabelStyle(wb, colorMap);
            CellStyle totalValue = createTotalValueStyle(wb, colorMap);

            XSSFSheet sheet = wb.createSheet("Outstanding Fees");
            sheet.setDisplayGridlines(true);
            CalendarType calType = CalendarType.ETHIOPIAN;
            String monthName = EthiopianCalendarUtil.getMonthName(month, calType, "en");

            buildHeaderBlock(sheet, school.getName(), "Outstanding Fees Follow-up Report",
                    monthName + " " + year + " · " + list.size() + " Unpaid Fees (Parent Call List)", wb, colorMap, 10);

            String[] headers = {"#", "Student Name", "Grade", "Parent Name", "Parent Phone", "Fee Type", "Amount Due (ETB)", "Status", "Paid (ETB)", "Balance (ETB)"};
            buildTableHeader(sheet, 4, headers, headerNavy);

            int rIdx = 5;
            for (int i = 0; i < list.size(); i++) {
                OutstandingItem item = list.get(i);
                boolean isOdd = (i % 2 == 1);
                CellStyle rStyle = isOdd ? regOdd : regEven;
                CellStyle cStyle = isOdd ? currOdd : currEven;

                Row row = sheet.createRow(rIdx++);
                row.setHeightInPoints(20);

                row.createCell(0).setCellValue(i + 1);
                row.getCell(0).setCellStyle(rStyle);

                row.createCell(1).setCellValue(item.studentName);
                row.getCell(1).setCellStyle(rStyle);

                row.createCell(2).setCellValue(item.grade);
                row.getCell(2).setCellStyle(rStyle);

                row.createCell(3).setCellValue(item.parentName);
                row.getCell(3).setCellStyle(rStyle);

                row.createCell(4).setCellValue(item.parentPhone);
                row.getCell(4).setCellStyle(rStyle);

                row.createCell(5).setCellValue(item.feeTypeName);
                row.getCell(5).setCellStyle(rStyle);

                row.createCell(6).setCellValue(item.amountDue != null ? item.amountDue.doubleValue() : 0.0);
                row.getCell(6).setCellStyle(cStyle);

                row.createCell(7).setCellValue(item.status);
                row.getCell(7).setCellStyle(rStyle);

                row.createCell(8).setCellValue(item.amountPaid != null ? item.amountPaid.doubleValue() : 0.0);
                row.getCell(8).setCellStyle(cStyle);

                row.createCell(9).setCellValue(item.balance != null ? item.balance.doubleValue() : 0.0);
                row.getCell(9).setCellStyle(cStyle);
            }

            Row totalRow = sheet.createRow(rIdx);
            totalRow.setHeightInPoints(22);
            for (int col = 0; col < 6; col++) {
                Cell c = totalRow.createCell(col);
                c.setCellStyle(totalLabel);
                if (col == 0) c.setCellValue("Total Outstanding (" + list.size() + " fees)");
            }
            sheet.addMergedRegion(new CellRangeAddress(rIdx, rIdx, 0, 5));
            Cell valCell = totalRow.createCell(6);
            valCell.setCellValue(totalOutstanding.doubleValue());
            valCell.setCellStyle(totalValue);
            Cell stCell = totalRow.createCell(7);
            stCell.setCellStyle(totalLabel);

            Cell paidTotalCell = totalRow.createCell(8);
            paidTotalCell.setCellValue(list.stream().map(i -> i.amountPaid != null ? i.amountPaid : BigDecimal.ZERO).reduce(BigDecimal.ZERO, BigDecimal::add).doubleValue());
            paidTotalCell.setCellStyle(totalValue);

            Cell balTotalCell = totalRow.createCell(9);
            balTotalCell.setCellValue(totalOutstanding.doubleValue());
            balTotalCell.setCellStyle(totalValue);

            for (int i = 0; i < 10; i++) sheet.autoSizeColumn(i);

            wb.write(baos);
            return baos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate Outstanding Fees Excel: " + e.getMessage(), e);
        }
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // 4. FEE COLLECTION SUMMARY (MANAGEMENT REPORT)
    // ─────────────────────────────────────────────────────────────────────────────
    public byte[] generateFeeCollectionSummary(Long schoolId, Integer month, Integer year, String format) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        List<Student> activeStudents = studentRepository.findBySchoolIdAndIsActiveTrue(schoolId);
        List<FeeType> activeFeeTypes = feeTypeRepository.findBySchoolIdAndIsActiveTrue(schoolId);
        List<Payment> monthPayments = paymentRepository.findBySchoolIdAndMonthAndYear(schoolId, month, year).stream()
                .filter(p -> "PAID".equalsIgnoreCase(p.getStatus()))
                .collect(Collectors.toList());

        // Calculate expected revenue and collected revenue
        BigDecimal totalExpected = BigDecimal.ZERO;
        BigDecimal totalCollected = BigDecimal.ZERO;

        List<com.schoolpay.model.StudentCharge> charges = (studentChargeRepository != null)
                ? studentChargeRepository.findBySchoolIdAndMonthAndYear(schoolId, month, year)
                : Collections.emptyList();

        if (!charges.isEmpty()) {
            totalExpected = charges.stream()
                    .map(com.schoolpay.model.StudentCharge::getAmountDue)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            totalCollected = charges.stream()
                    .map(com.schoolpay.model.StudentCharge::getAmountPaid)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
        } else {
            for (Student st : activeStudents) {
                boolean hasBus = Boolean.TRUE.equals(st.getHasBus());
                for (FeeType ft : activeFeeTypes) {
                    if (hasBus || !"BUS".equalsIgnoreCase(ft.getType())) {
                        if (ft.getAmount() != null) {
                            totalExpected = totalExpected.add(ft.getAmount());
                        }
                    }
                }
            }
            totalCollected = monthPayments.stream()
                    .map(Payment::getAmount)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
        }

        double collectionRate = totalExpected.compareTo(BigDecimal.ZERO) > 0
                ? Math.min(100.0, Math.round((totalCollected.doubleValue() / totalExpected.doubleValue()) * 1000.0) / 10.0)
                : 0.0;

        if ("pdf".equalsIgnoreCase(format)) {
            return buildFeeCollectionSummaryPdf(school, month, year, activeStudents, activeFeeTypes,
                    monthPayments, totalExpected, totalCollected, collectionRate);
        } else {
            return buildFeeCollectionSummaryExcel(school, month, year, activeStudents, activeFeeTypes,
                    monthPayments, totalExpected, totalCollected, collectionRate);
        }
    }

    private byte[] buildFeeCollectionSummaryPdf(School school, Integer month, Integer year,
                                                List<Student> activeStudents, List<FeeType> activeFeeTypes,
                                                List<Payment> monthPayments, BigDecimal totalExpected,
                                                BigDecimal totalCollected, double collectionRate) {
        try {
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            // 1 page executive summary
            Document document = new Document(PageSize.A4, 25, 25, 25, 25);
            PdfWriter.getInstance(document, baos);
            document.open();

            float usableWidth = PageSize.A4.getWidth() - 50;
            CalendarType calType = CalendarType.ETHIOPIAN;
            String monthName = EthiopianCalendarUtil.getMonthName(month, calType, "en");

            document.add(pdfBuilder.createHeaderBand(
                    school.getName(), "Fee Collection Summary — Executive Report",
                    monthName + " " + year, usableWidth));

            // Key Metrics 4-Box Grid
            PdfPTable kpiTable = new PdfPTable(4);
            kpiTable.setWidthPercentage(100);
            kpiTable.setSpacingBefore(12);

            String[] kpiTitles = {"Active Students", "Expected Revenue", "Total Collected", "Collection Rate"};
            String[] kpiValues = {
                    String.valueOf(activeStudents.size()),
                    "ETB " + formatAmount(totalExpected),
                    "ETB " + formatAmount(totalCollected),
                    collectionRate + "%"
            };

            for (int i = 0; i < 4; i++) {
                PdfPCell box = new PdfPCell();
                box.setBackgroundColor(PdfReportBuilder.LIGHT_BLUE);
                box.setPadding(8);
                box.setBorder(Rectangle.NO_BORDER);
                box.addElement(new Paragraph(kpiTitles[i], pdfBuilder.smallFont()));
                box.addElement(new Paragraph(kpiValues[i], pdfBuilder.boldFont()));
                kpiTable.addCell(box);
            }
            document.add(kpiTable);

            // Fee Type Breakdown Table
            Paragraph pFee = new Paragraph("Fee Type Collection Breakdown", pdfBuilder.boldFont());
            pFee.setSpacingBefore(12);
            pFee.setSpacingAfter(4);
            document.add(pFee);

            String[] feeHeaders = {"Fee Type", "Category", "Expected (ETB)", "Collected (ETB)", "Rate %"};
            float[] feeWidths = {2.5f, 1.5f, 2f, 2f, 1.2f};
            PdfPTable feeTable = pdfBuilder.createDataTable(feeHeaders, feeWidths);

            int feeRowIdx = 0;
            for (FeeType ft : activeFeeTypes) {
                long eligibleCount = activeStudents.stream()
                        .filter(st -> Boolean.TRUE.equals(st.getHasBus()) || !"BUS".equalsIgnoreCase(ft.getType()))
                        .count();
                BigDecimal expectedFt = ft.getAmount() != null
                        ? ft.getAmount().multiply(BigDecimal.valueOf(eligibleCount))
                        : BigDecimal.ZERO;

                BigDecimal collectedFt = monthPayments.stream()
                        .filter(p -> p.getFeeType() != null && ft.getId().equals(p.getFeeType().getId()))
                        .map(Payment::getAmount)
                        .filter(Objects::nonNull)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);

                double rate = expectedFt.compareTo(BigDecimal.ZERO) > 0
                        ? Math.min(100.0, Math.round((collectedFt.doubleValue() / expectedFt.doubleValue()) * 1000.0) / 10.0)
                        : 0.0;

                pdfBuilder.addDataRow(feeTable, new String[]{
                        ft.getName(),
                        formatCategory(ft.getType()),
                        "ETB " + formatAmount(expectedFt),
                        "ETB " + formatAmount(collectedFt),
                        rate + "%"
                }, feeRowIdx++);
            }
            pdfBuilder.addTotalRow(feeTable, "Total All Fees", "ETB " + formatAmount(totalCollected), 5);
            document.add(feeTable);

            // Grade Level Breakdown Table
            Paragraph pGrade = new Paragraph("Class / Grade Collection Performance", pdfBuilder.boldFont());
            pGrade.setSpacingBefore(12);
            pGrade.setSpacingAfter(4);
            document.add(pGrade);

            String[] gradeHeaders = {"Grade / Class", "Students", "Expected (ETB)", "Collected (ETB)", "Rate %"};
            float[] gradeWidths = {2f, 1.2f, 2f, 2f, 1.2f};
            PdfPTable gradeTable = pdfBuilder.createDataTable(gradeHeaders, gradeWidths);

            Map<String, List<Student>> byGrade = activeStudents.stream()
                    .collect(Collectors.groupingBy(Student::getGrade, TreeMap::new, Collectors.toList()));

            int gradeRowIdx = 0;
            for (Map.Entry<String, List<Student>> entry : byGrade.entrySet()) {
                String gradeName = entry.getKey();
                List<Student> gStudents = entry.getValue();

                BigDecimal gExpected = BigDecimal.ZERO;
                for (Student st : gStudents) {
                    boolean hasBus = Boolean.TRUE.equals(st.getHasBus());
                    for (FeeType ft : activeFeeTypes) {
                        if (hasBus || !"BUS".equalsIgnoreCase(ft.getType())) {
                            if (ft.getAmount() != null) gExpected = gExpected.add(ft.getAmount());
                        }
                    }
                }

                Set<Long> studentIds = gStudents.stream().map(Student::getId).collect(Collectors.toSet());
                BigDecimal gCollected = monthPayments.stream()
                        .filter(p -> p.getStudent() != null && studentIds.contains(p.getStudent().getId()))
                        .map(Payment::getAmount)
                        .filter(Objects::nonNull)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);

                double rate = gExpected.compareTo(BigDecimal.ZERO) > 0
                        ? Math.min(100.0, Math.round((gCollected.doubleValue() / gExpected.doubleValue()) * 1000.0) / 10.0)
                        : 0.0;

                pdfBuilder.addDataRow(gradeTable, new String[]{
                        gradeName,
                        String.valueOf(gStudents.size()),
                        "ETB " + formatAmount(gExpected),
                        "ETB " + formatAmount(gCollected),
                        rate + "%"
                }, gradeRowIdx++);
            }
            pdfBuilder.addTotalRow(gradeTable, "Total All Classes", "ETB " + formatAmount(totalCollected), 5);
            document.add(gradeTable);

            document.close();
            return baos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate Fee Collection Summary PDF: " + e.getMessage(), e);
        }
    }

    private byte[] buildFeeCollectionSummaryExcel(School school, Integer month, Integer year,
                                                  List<Student> activeStudents, List<FeeType> activeFeeTypes,
                                                  List<Payment> monthPayments, BigDecimal totalExpected,
                                                  BigDecimal totalCollected, double collectionRate) {
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            IndexedColorMap colorMap = wb.getStylesSource().getIndexedColors();
            CellStyle headerNavy = createHeaderStyle(wb, true, colorMap);
            CellStyle regEven = createDataRowStyle(wb, false, false, colorMap);
            CellStyle regOdd = createDataRowStyle(wb, true, false, colorMap);
            CellStyle currEven = createDataRowStyle(wb, false, true, colorMap);
            CellStyle currOdd = createDataRowStyle(wb, true, true, colorMap);
            CellStyle totalLabel = createTotalLabelStyle(wb, colorMap);
            CellStyle totalValue = createTotalValueStyle(wb, colorMap);

            CalendarType calType = CalendarType.ETHIOPIAN;
            String monthName = EthiopianCalendarUtil.getMonthName(month, calType, "en");

            // ── SHEET 1: Summary stats ──────────────────────────────────────────
            XSSFSheet sheet1 = wb.createSheet("Summary Stats");
            sheet1.setDisplayGridlines(true);
            buildHeaderBlock(sheet1, school.getName(), "Fee Collection Management Summary",
                    monthName + " " + year + " · Collection Rate: " + collectionRate + "%", wb, colorMap, 5);

            String[] s1Headers = {"Fee Type", "Category", "Expected (ETB)", "Collected (ETB)", "Collection Rate"};
            buildTableHeader(sheet1, 4, s1Headers, headerNavy);

            int rIdx = 5;
            for (int i = 0; i < activeFeeTypes.size(); i++) {
                FeeType ft = activeFeeTypes.get(i);
                long eligibleCount = activeStudents.stream()
                        .filter(st -> Boolean.TRUE.equals(st.getHasBus()) || !"BUS".equalsIgnoreCase(ft.getType()))
                        .count();
                BigDecimal expectedFt = ft.getAmount() != null
                        ? ft.getAmount().multiply(BigDecimal.valueOf(eligibleCount))
                        : BigDecimal.ZERO;

                BigDecimal collectedFt = monthPayments.stream()
                        .filter(p -> p.getFeeType() != null && ft.getId().equals(p.getFeeType().getId()))
                        .map(Payment::getAmount)
                        .filter(Objects::nonNull)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);

                double rate = expectedFt.compareTo(BigDecimal.ZERO) > 0
                        ? Math.min(100.0, Math.round((collectedFt.doubleValue() / expectedFt.doubleValue()) * 1000.0) / 10.0)
                        : 0.0;

                boolean isOdd = (i % 2 == 1);
                CellStyle rStyle = isOdd ? regOdd : regEven;
                CellStyle cStyle = isOdd ? currOdd : currEven;

                Row row = sheet1.createRow(rIdx++);
                row.setHeightInPoints(20);

                row.createCell(0).setCellValue(ft.getName());
                row.getCell(0).setCellStyle(rStyle);

                row.createCell(1).setCellValue(formatCategory(ft.getType()));
                row.getCell(1).setCellStyle(rStyle);

                row.createCell(2).setCellValue(expectedFt.doubleValue());
                row.getCell(2).setCellStyle(cStyle);

                row.createCell(3).setCellValue(collectedFt.doubleValue());
                row.getCell(3).setCellStyle(cStyle);

                row.createCell(4).setCellValue(rate + "%");
                row.getCell(4).setCellStyle(rStyle);
            }

            Row s1Total = sheet1.createRow(rIdx);
            s1Total.setHeightInPoints(22);
            Cell s1Label = s1Total.createCell(0);
            s1Label.setCellValue("Total / Overall");
            s1Label.setCellStyle(totalLabel);
            Cell s1Blank = s1Total.createCell(1);
            s1Blank.setCellStyle(totalLabel);
            Cell s1Exp = s1Total.createCell(2);
            s1Exp.setCellValue(totalExpected.doubleValue());
            s1Exp.setCellStyle(totalValue);
            Cell s1Col = s1Total.createCell(3);
            s1Col.setCellValue(totalCollected.doubleValue());
            s1Col.setCellStyle(totalValue);
            Cell s1Rate = s1Total.createCell(4);
            s1Rate.setCellValue(collectionRate + "%");
            s1Rate.setCellStyle(totalLabel);

            // ── SHEET 2: Class breakdown ────────────────────────────────────────
            XSSFSheet sheet2 = wb.createSheet("Class Breakdown");
            sheet2.setDisplayGridlines(true);
            buildHeaderBlock(sheet2, school.getName(), "Class / Grade Collection Performance",
                    monthName + " " + year, wb, colorMap, 5);

            String[] s2Headers = {"Grade / Class", "Students", "Expected (ETB)", "Collected (ETB)", "Collection Rate"};
            buildTableHeader(sheet2, 4, s2Headers, headerNavy);

            int rIdx2 = 5;
            Map<String, List<Student>> byGrade = activeStudents.stream()
                    .collect(Collectors.groupingBy(Student::getGrade, TreeMap::new, Collectors.toList()));

            int gIdx = 0;
            for (Map.Entry<String, List<Student>> entry : byGrade.entrySet()) {
                String gradeName = entry.getKey();
                List<Student> gStudents = entry.getValue();

                BigDecimal gExpected = BigDecimal.ZERO;
                for (Student st : gStudents) {
                    boolean hasBus = Boolean.TRUE.equals(st.getHasBus());
                    for (FeeType ft : activeFeeTypes) {
                        if (hasBus || !"BUS".equalsIgnoreCase(ft.getType())) {
                            if (ft.getAmount() != null) gExpected = gExpected.add(ft.getAmount());
                        }
                    }
                }

                Set<Long> studentIds = gStudents.stream().map(Student::getId).collect(Collectors.toSet());
                BigDecimal gCollected = monthPayments.stream()
                        .filter(p -> p.getStudent() != null && studentIds.contains(p.getStudent().getId()))
                        .map(Payment::getAmount)
                        .filter(Objects::nonNull)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);

                double rate = gExpected.compareTo(BigDecimal.ZERO) > 0
                        ? Math.min(100.0, Math.round((gCollected.doubleValue() / gExpected.doubleValue()) * 1000.0) / 10.0)
                        : 0.0;

                boolean isOdd = (gIdx % 2 == 1);
                CellStyle rStyle = isOdd ? regOdd : regEven;
                CellStyle cStyle = isOdd ? currOdd : currEven;

                Row row = sheet2.createRow(rIdx2++);
                row.setHeightInPoints(20);

                row.createCell(0).setCellValue(gradeName);
                row.getCell(0).setCellStyle(rStyle);

                row.createCell(1).setCellValue(gStudents.size());
                row.getCell(1).setCellStyle(rStyle);

                row.createCell(2).setCellValue(gExpected.doubleValue());
                row.getCell(2).setCellStyle(cStyle);

                row.createCell(3).setCellValue(gCollected.doubleValue());
                row.getCell(3).setCellStyle(cStyle);

                row.createCell(4).setCellValue(rate + "%");
                row.getCell(4).setCellStyle(rStyle);
                gIdx++;
            }

            Row s2Total = sheet2.createRow(rIdx2);
            s2Total.setHeightInPoints(22);
            Cell s2Label = s2Total.createCell(0);
            s2Label.setCellValue("Total All Classes");
            s2Label.setCellStyle(totalLabel);
            Cell s2Count = s2Total.createCell(1);
            s2Count.setCellValue(activeStudents.size());
            s2Count.setCellStyle(totalLabel);
            Cell s2Exp = s2Total.createCell(2);
            s2Exp.setCellValue(totalExpected.doubleValue());
            s2Exp.setCellStyle(totalValue);
            Cell s2Col = s2Total.createCell(3);
            s2Col.setCellValue(totalCollected.doubleValue());
            s2Col.setCellStyle(totalValue);
            Cell s2Rate = s2Total.createCell(4);
            s2Rate.setCellValue(collectionRate + "%");
            s2Rate.setCellStyle(totalLabel);

            for (int i = 0; i < 5; i++) sheet1.autoSizeColumn(i);
            for (int i = 0; i < 5; i++) sheet2.autoSizeColumn(i);

            wb.write(baos);
            return baos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate Fee Collection Summary Excel: " + e.getMessage(), e);
        }
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // 5. SUPER ADMIN: SYSTEM PAYMENT SUMMARY REPORT
    // ─────────────────────────────────────────────────────────────────────────────
    public byte[] generateSystemSummary(Integer month, Integer year, String format) {
        List<Payment> monthPayments = paymentRepository.findByMonthAndYear(month, year).stream()
                .filter(p -> "PAID".equalsIgnoreCase(p.getStatus()))
                .sorted(Comparator.comparing(Payment::getPaidAt, Comparator.nullsLast(Comparator.naturalOrder())))
                .collect(Collectors.toList());
        List<School> schools = schoolRepository.findAll();

        if ("pdf".equalsIgnoreCase(format)) {
            return buildSystemSummaryPdf(month, year, monthPayments, schools);
        } else {
            return buildSystemSummaryExcel(month, year, monthPayments, schools);
        }
    }

    private byte[] buildSystemSummaryPdf(Integer month, Integer year, List<Payment> monthPayments, List<School> schools) {
        try {
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            Document document = new Document(PageSize.A4, 25, 25, 25, 25);
            PdfWriter.getInstance(document, baos);
            document.open();

            float usableWidth = PageSize.A4.getWidth() - 50;
            CalendarType calType = CalendarType.ETHIOPIAN;
            String monthName = EthiopianCalendarUtil.getMonthName(month, calType, "en");

            document.add(pdfBuilder.createHeaderBand(
                    "SchoolPay Platform Administration",
                    "System Payment Summary — Executive Report",
                    monthName + " " + year, usableWidth));

            long activeSchoolsCount = schools.stream()
                    .filter(s -> "ACTIVE".equalsIgnoreCase(s.getSubscriptionStatus()) || "TRIAL".equalsIgnoreCase(s.getSubscriptionStatus()))
                    .count();

            BigDecimal totalVolume = monthPayments.stream()
                    .map(Payment::getAmount)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            // KPI Grid
            PdfPTable kpiTable = new PdfPTable(4);
            kpiTable.setWidthPercentage(100);
            kpiTable.setSpacingBefore(12);

            String[] kpiTitles = {"Total Schools", "Active / Trial", "Payments Processed", "Total Volume (ETB)"};
            String[] kpiValues = {
                    String.valueOf(schools.size()),
                    String.valueOf(activeSchoolsCount),
                    String.valueOf(monthPayments.size()),
                    "ETB " + formatAmount(totalVolume)
            };

            for (int i = 0; i < 4; i++) {
                PdfPCell box = new PdfPCell();
                box.setBackgroundColor(PdfReportBuilder.LIGHT_BLUE);
                box.setPadding(8);
                box.setBorder(Rectangle.NO_BORDER);
                box.addElement(new Paragraph(kpiTitles[i], pdfBuilder.smallFont()));
                box.addElement(new Paragraph(kpiValues[i], pdfBuilder.boldFont()));
                kpiTable.addCell(box);
            }
            document.add(kpiTable);

            // Top 3 schools by collection volume
            Paragraph pTop = new Paragraph("Top 3 Schools by Collection Volume", pdfBuilder.boldFont());
            pTop.setSpacingBefore(12);
            pTop.setSpacingAfter(4);
            document.add(pTop);

            Map<Long, BigDecimal> volumeBySchool = monthPayments.stream()
                    .filter(p -> p.getSchool() != null)
                    .collect(Collectors.groupingBy(
                            p -> p.getSchool().getId(),
                            Collectors.reducing(BigDecimal.ZERO, p -> p.getAmount() != null ? p.getAmount() : BigDecimal.ZERO, BigDecimal::add)
                    ));

            List<School> topSchools = schools.stream()
                    .sorted((s1, s2) -> volumeBySchool.getOrDefault(s2.getId(), BigDecimal.ZERO)
                            .compareTo(volumeBySchool.getOrDefault(s1.getId(), BigDecimal.ZERO)))
                    .limit(3)
                    .collect(Collectors.toList());

            String[] topHeaders = {"Rank", "School Name", "Status", "Volume Collected (ETB)"};
            float[] topWidths = {1f, 3f, 2f, 2.5f};
            PdfPTable topTable = pdfBuilder.createDataTable(topHeaders, topWidths);

            for (int i = 0; i < topSchools.size(); i++) {
                School s = topSchools.get(i);
                BigDecimal vol = volumeBySchool.getOrDefault(s.getId(), BigDecimal.ZERO);
                pdfBuilder.addDataRow(topTable, new String[]{
                        "#" + (i + 1),
                        s.getName(),
                        s.getSubscriptionStatus() != null ? s.getSubscriptionStatus() : "TRIAL",
                        "ETB " + formatAmount(vol)
                }, i);
            }
            document.add(topTable);

            // Bottom 3 schools by collection rate
            Paragraph pBottom = new Paragraph("Bottom 3 Schools by Collection Rate (Follow-up Needed)", pdfBuilder.boldFont());
            pBottom.setSpacingBefore(12);
            pBottom.setSpacingAfter(4);
            document.add(pBottom);

            List<SchoolPerformanceItem> perfList = computeSchoolsPerformance(month, year, schools, monthPayments);
            List<SchoolPerformanceItem> bottomSchools = perfList.stream()
                    .sorted(Comparator.comparingDouble(p -> p.collectionRate))
                    .limit(3)
                    .collect(Collectors.toList());

            String[] botHeaders = {"School Name", "Active Students", "Expected (ETB)", "Collected (ETB)", "Rate %"};
            float[] botWidths = {3f, 1.5f, 2f, 2f, 1.2f};
            PdfPTable botTable = pdfBuilder.createDataTable(botHeaders, botWidths);

            for (int i = 0; i < bottomSchools.size(); i++) {
                SchoolPerformanceItem item = bottomSchools.get(i);
                pdfBuilder.addDataRow(botTable, new String[]{
                        item.schoolName,
                        String.valueOf(item.activeStudents),
                        "ETB " + formatAmount(item.expected),
                        "ETB " + formatAmount(item.collected),
                        item.collectionRate + "%"
                }, i);
            }
            document.add(botTable);

            document.close();
            return baos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate System Summary PDF: " + e.getMessage(), e);
        }
    }

    private byte[] buildSystemSummaryExcel(Integer month, Integer year, List<Payment> monthPayments, List<School> schools) {
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            IndexedColorMap colorMap = wb.getStylesSource().getIndexedColors();
            CellStyle headerNavy = createHeaderStyle(wb, true, colorMap);
            CellStyle regEven = createDataRowStyle(wb, false, false, colorMap);
            CellStyle regOdd = createDataRowStyle(wb, true, false, colorMap);
            CellStyle currEven = createDataRowStyle(wb, false, true, colorMap);
            CellStyle currOdd = createDataRowStyle(wb, true, true, colorMap);
            CellStyle totalLabel = createTotalLabelStyle(wb, colorMap);
            CellStyle totalValue = createTotalValueStyle(wb, colorMap);

            CalendarType calType = CalendarType.ETHIOPIAN;
            String monthName = EthiopianCalendarUtil.getMonthName(month, calType, "en");

            // ── SHEET 1: All Payments ───────────────────────────────────────────
            XSSFSheet sheet1 = wb.createSheet("All Payments");
            sheet1.setDisplayGridlines(true);
            buildHeaderBlock(sheet1, "Platform", "System-Wide Payments Log",
                    monthName + " " + year + " · " + monthPayments.size() + " Total Processed Payments", wb, colorMap, 8);

            String[] s1Headers = {"#", "School", "Student", "Grade", "Fee Type", "Amount (ETB)", "Method", "Paid At"};
            buildTableHeader(sheet1, 4, s1Headers, headerNavy);

            int rIdx = 5;
            BigDecimal grandTotal = BigDecimal.ZERO;
            for (int i = 0; i < monthPayments.size(); i++) {
                Payment p = monthPayments.get(i);
                boolean isOdd = (i % 2 == 1);
                CellStyle rStyle = isOdd ? regOdd : regEven;
                CellStyle cStyle = isOdd ? currOdd : currEven;

                Row row = sheet1.createRow(rIdx++);
                row.setHeightInPoints(20);

                row.createCell(0).setCellValue(i + 1);
                row.getCell(0).setCellStyle(rStyle);

                row.createCell(1).setCellValue(p.getSchool() != null ? p.getSchool().getName() : "-");
                row.getCell(1).setCellStyle(rStyle);

                row.createCell(2).setCellValue(p.getStudent() != null ? p.getStudent().getFullName() : "-");
                row.getCell(2).setCellStyle(rStyle);

                row.createCell(3).setCellValue(p.getStudent() != null ? p.getStudent().getGrade() : "-");
                row.getCell(3).setCellStyle(rStyle);

                row.createCell(4).setCellValue(p.getFeeType() != null ? p.getFeeType().getName() : "-");
                row.getCell(4).setCellStyle(rStyle);

                BigDecimal amt = p.getAmount() != null ? p.getAmount() : BigDecimal.ZERO;
                grandTotal = grandTotal.add(amt);
                row.createCell(5).setCellValue(amt.doubleValue());
                row.getCell(5).setCellStyle(cStyle);

                row.createCell(6).setCellValue(p.getPaymentMethod() != null ? p.getPaymentMethod() : "CASH");
                row.getCell(6).setCellStyle(rStyle);

                row.createCell(7).setCellValue(formatPaidAt(p.getPaidAt()));
                row.getCell(7).setCellStyle(rStyle);
            }

            Row s1Total = sheet1.createRow(rIdx);
            s1Total.setHeightInPoints(22);
            for (int col = 0; col < 5; col++) {
                Cell c = s1Total.createCell(col);
                c.setCellStyle(totalLabel);
                if (col == 0) c.setCellValue("System Grand Total (" + monthPayments.size() + " payments)");
            }
            sheet1.addMergedRegion(new CellRangeAddress(rIdx, rIdx, 0, 4));
            Cell s1Val = s1Total.createCell(5);
            s1Val.setCellValue(grandTotal.doubleValue());
            s1Val.setCellStyle(totalValue);
            for (int col = 6; col < 8; col++) {
                Cell c = s1Total.createCell(col);
                c.setCellStyle(totalLabel);
            }

            // ── SHEET 2: School-by-school summary ───────────────────────────────
            XSSFSheet sheet2 = wb.createSheet("School Summary");
            sheet2.setDisplayGridlines(true);
            buildHeaderBlock(sheet2, "Platform", "School-by-School Collection Summary",
                    monthName + " " + year + " · " + schools.size() + " Schools", wb, colorMap, 6);

            String[] s2Headers = {"#", "School", "Active Students", "Total Collected (ETB)", "Collection Rate", "Subscription Status"};
            buildTableHeader(sheet2, 4, s2Headers, headerNavy);

            List<SchoolPerformanceItem> perfList = computeSchoolsPerformance(month, year, schools, monthPayments);
            int rIdx2 = 5;
            BigDecimal sumCollected = BigDecimal.ZERO;
            int sumStudents = 0;

            for (int i = 0; i < perfList.size(); i++) {
                SchoolPerformanceItem item = perfList.get(i);
                sumCollected = sumCollected.add(item.collected);
                sumStudents += item.activeStudents;

                boolean isOdd = (i % 2 == 1);
                CellStyle rStyle = isOdd ? regOdd : regEven;
                CellStyle cStyle = isOdd ? currOdd : currEven;

                Row row = sheet2.createRow(rIdx2++);
                row.setHeightInPoints(20);

                row.createCell(0).setCellValue(i + 1);
                row.getCell(0).setCellStyle(rStyle);

                row.createCell(1).setCellValue(item.schoolName);
                row.getCell(1).setCellStyle(rStyle);

                row.createCell(2).setCellValue(item.activeStudents);
                row.getCell(2).setCellStyle(rStyle);

                row.createCell(3).setCellValue(item.collected.doubleValue());
                row.getCell(3).setCellStyle(cStyle);

                row.createCell(4).setCellValue(item.collectionRate + "%");
                row.getCell(4).setCellStyle(rStyle);

                row.createCell(5).setCellValue(item.subscriptionStatus);
                row.getCell(5).setCellStyle(rStyle);
            }

            Row s2Total = sheet2.createRow(rIdx2);
            s2Total.setHeightInPoints(22);
            Cell s2L0 = s2Total.createCell(0);
            s2L0.setCellValue("All Schools Total");
            s2L0.setCellStyle(totalLabel);
            Cell s2L1 = s2Total.createCell(1);
            s2L1.setCellStyle(totalLabel);
            sheet2.addMergedRegion(new CellRangeAddress(rIdx2, rIdx2, 0, 1));
            Cell s2Students = s2Total.createCell(2);
            s2Students.setCellValue(sumStudents);
            s2Students.setCellStyle(totalLabel);
            Cell s2Val = s2Total.createCell(3);
            s2Val.setCellValue(sumCollected.doubleValue());
            s2Val.setCellStyle(totalValue);
            for (int c = 4; c < 6; c++) {
                Cell tc = s2Total.createCell(c);
                tc.setCellStyle(totalLabel);
            }

            for (int i = 0; i < 8; i++) sheet1.autoSizeColumn(i);
            for (int i = 0; i < 6; i++) sheet2.autoSizeColumn(i);

            wb.write(baos);
            return baos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate System Summary Excel: " + e.getMessage(), e);
        }
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // 6. SUPER ADMIN: SUBSCRIPTION REVENUE REPORT
    // ─────────────────────────────────────────────────────────────────────────────
    public byte[] generateRevenueReport(Integer year, String format) {
        List<Subscription> paidSubs = subscriptionRepository.findByBillingYear(year).stream()
                .filter(s -> "PAID".equalsIgnoreCase(s.getStatus()))
                .sorted(Comparator.comparing(Subscription::getBillingMonth, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(Subscription::getPaidAt, Comparator.nullsLast(Comparator.naturalOrder())))
                .collect(Collectors.toList());

        if ("pdf".equalsIgnoreCase(format)) {
            return buildRevenueReportPdf(year, paidSubs);
        } else {
            return buildRevenueReportExcel(year, paidSubs);
        }
    }

    private byte[] buildRevenueReportPdf(Integer year, List<Subscription> paidSubs) {
        try {
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            Document document = new Document(PageSize.A4, 25, 25, 25, 25);
            PdfWriter.getInstance(document, baos);
            document.open();

            float usableWidth = PageSize.A4.getWidth() - 50;
            document.add(pdfBuilder.createHeaderBand(
                    "SchoolPay SaaS Platform",
                    "Subscription Revenue Report " + year,
                    "Annual B2B Platform Revenue", usableWidth));

            BigDecimal grandTotal = paidSubs.stream()
                    .map(Subscription::getAmount)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            long distinctSchools = paidSubs.stream()
                    .filter(s -> s.getSchool() != null)
                    .map(s -> s.getSchool().getId())
                    .distinct()
                    .count();

            BigDecimal avgPerSchool = distinctSchools > 0
                    ? grandTotal.divide(BigDecimal.valueOf(distinctSchools), 2, java.math.RoundingMode.HALF_UP)
                    : BigDecimal.ZERO;

            // KPI Grid
            PdfPTable kpiTable = new PdfPTable(3);
            kpiTable.setWidthPercentage(100);
            kpiTable.setSpacingBefore(12);

            String[] kpiTitles = {"Paid Invoices", "Total Revenue (ETB)", "Average per School"};
            String[] kpiValues = {
                    String.valueOf(paidSubs.size()),
                    "ETB " + formatAmount(grandTotal),
                    "ETB " + formatAmount(avgPerSchool)
            };

            for (int i = 0; i < 3; i++) {
                PdfPCell box = new PdfPCell();
                box.setBackgroundColor(PdfReportBuilder.LIGHT_BLUE);
                box.setPadding(8);
                box.setBorder(Rectangle.NO_BORDER);
                box.addElement(new Paragraph(kpiTitles[i], pdfBuilder.smallFont()));
                box.addElement(new Paragraph(kpiValues[i], pdfBuilder.boldFont()));
                kpiTable.addCell(box);
            }
            document.add(kpiTable);

            // Monthly breakdown table
            Paragraph pMonth = new Paragraph("Monthly Revenue Progression", pdfBuilder.boldFont());
            pMonth.setSpacingBefore(12);
            pMonth.setSpacingAfter(4);
            document.add(pMonth);

            String[] headers = {"Month", "Paid Invoices", "Revenue (ETB)"};
            float[] widths = {2.5f, 1.5f, 2.5f};
            PdfPTable table = pdfBuilder.createDataTable(headers, widths);

            for (int m = 1; m <= 12; m++) {
                final int mNum = m;
                List<Subscription> mSubs = paidSubs.stream()
                        .filter(s -> s.getBillingMonth() != null && s.getBillingMonth() == mNum)
                        .collect(Collectors.toList());

                BigDecimal mRev = mSubs.stream()
                        .map(Subscription::getAmount)
                        .filter(Objects::nonNull)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);

                String mName = Month.of(mNum).getDisplayName(TextStyle.FULL, Locale.ENGLISH);
                pdfBuilder.addDataRow(table, new String[]{
                        mName,
                        String.valueOf(mSubs.size()),
                        "ETB " + formatAmount(mRev)
                }, m - 1);
            }

            pdfBuilder.addTotalRow(table, "Full Year SaaS Revenue (" + paidSubs.size() + " invoices)",
                    "ETB " + formatAmount(grandTotal), 3);
            document.add(table);

            document.close();
            return baos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate Revenue Report PDF: " + e.getMessage(), e);
        }
    }

    private byte[] buildRevenueReportExcel(Integer year, List<Subscription> paidSubs) {
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            IndexedColorMap colorMap = wb.getStylesSource().getIndexedColors();
            CellStyle headerNavy = createHeaderStyle(wb, true, colorMap);
            CellStyle regEven = createDataRowStyle(wb, false, false, colorMap);
            CellStyle regOdd = createDataRowStyle(wb, true, false, colorMap);
            CellStyle currEven = createDataRowStyle(wb, false, true, colorMap);
            CellStyle currOdd = createDataRowStyle(wb, true, true, colorMap);
            CellStyle totalLabel = createTotalLabelStyle(wb, colorMap);
            CellStyle totalValue = createTotalValueStyle(wb, colorMap);

            BigDecimal grandTotal = paidSubs.stream()
                    .map(Subscription::getAmount)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            // ── SHEET 1: All Subscriptions ──────────────────────────────────────
            XSSFSheet sheet1 = wb.createSheet("All Subscriptions");
            sheet1.setDisplayGridlines(true);
            buildHeaderBlock(sheet1, "Platform", "SaaS Subscription Payments Log",
                    "Year " + year + " · " + paidSubs.size() + " Paid Invoices", wb, colorMap, 6);

            String[] s1Headers = {"#", "School", "Period", "Amount (ETB)", "Paid Date", "Payment Method"};
            buildTableHeader(sheet1, 4, s1Headers, headerNavy);

            int rIdx = 5;
            for (int i = 0; i < paidSubs.size(); i++) {
                Subscription sub = paidSubs.get(i);
                boolean isOdd = (i % 2 == 1);
                CellStyle rStyle = isOdd ? regOdd : regEven;
                CellStyle cStyle = isOdd ? currOdd : currEven;

                Row row = sheet1.createRow(rIdx++);
                row.setHeightInPoints(20);

                row.createCell(0).setCellValue(i + 1);
                row.getCell(0).setCellStyle(rStyle);

                row.createCell(1).setCellValue(sub.getSchool() != null ? sub.getSchool().getName() : "-");
                row.getCell(1).setCellStyle(rStyle);

                String period = (sub.getBillingMonth() != null ? Month.of(sub.getBillingMonth()).getDisplayName(TextStyle.SHORT, Locale.ENGLISH) : "")
                        + " " + (sub.getBillingYear() != null ? sub.getBillingYear() : "");
                row.createCell(2).setCellValue(period);
                row.getCell(2).setCellStyle(rStyle);

                BigDecimal amt = sub.getAmount() != null ? sub.getAmount() : BigDecimal.ZERO;
                row.createCell(3).setCellValue(amt.doubleValue());
                row.getCell(3).setCellStyle(cStyle);

                row.createCell(4).setCellValue(formatPaidAt(sub.getPaidAt()));
                row.getCell(4).setCellStyle(rStyle);

                String method = sub.getNotes() != null && sub.getNotes().contains("TELEBIRR") ? "TELEBIRR" : "Electronic / Telebirr";
                row.createCell(5).setCellValue(method);
                row.getCell(5).setCellStyle(rStyle);
            }

            Row s1Total = sheet1.createRow(rIdx);
            s1Total.setHeightInPoints(22);
            for (int col = 0; col < 3; col++) {
                Cell c = s1Total.createCell(col);
                c.setCellStyle(totalLabel);
                if (col == 0) c.setCellValue("Total Paid Subscriptions (" + paidSubs.size() + " invoices)");
            }
            sheet1.addMergedRegion(new CellRangeAddress(rIdx, rIdx, 0, 2));
            Cell s1Val = s1Total.createCell(3);
            s1Val.setCellValue(grandTotal.doubleValue());
            s1Val.setCellStyle(totalValue);
            for (int col = 4; col < 6; col++) {
                Cell c = s1Total.createCell(col);
                c.setCellStyle(totalLabel);
            }

            // ── SHEET 2: Monthly Totals ─────────────────────────────────────────
            XSSFSheet sheet2 = wb.createSheet("Monthly Totals");
            sheet2.setDisplayGridlines(true);
            buildHeaderBlock(sheet2, "Platform", "Annual SaaS Revenue Breakdown",
                    "Year " + year + " · 12 Months Progression", wb, colorMap, 4);

            String[] s2Headers = {"Month", "Paid Invoices", "Revenue (ETB)", "Cumulative Revenue (ETB)"};
            buildTableHeader(sheet2, 4, s2Headers, headerNavy);

            int rIdx2 = 5;
            BigDecimal cumRev = BigDecimal.ZERO;

            for (int m = 1; m <= 12; m++) {
                final int mNum = m;
                List<Subscription> mSubs = paidSubs.stream()
                        .filter(s -> s.getBillingMonth() != null && s.getBillingMonth() == mNum)
                        .collect(Collectors.toList());

                BigDecimal mRev = mSubs.stream()
                        .map(Subscription::getAmount)
                        .filter(Objects::nonNull)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);
                cumRev = cumRev.add(mRev);

                boolean isOdd = (m % 2 == 1);
                CellStyle rStyle = isOdd ? regOdd : regEven;
                CellStyle cStyle = isOdd ? currOdd : currEven;

                Row row = sheet2.createRow(rIdx2++);
                row.setHeightInPoints(20);

                row.createCell(0).setCellValue(Month.of(mNum).getDisplayName(TextStyle.FULL, Locale.ENGLISH));
                row.getCell(0).setCellStyle(rStyle);

                row.createCell(1).setCellValue(mSubs.size());
                row.getCell(1).setCellStyle(rStyle);

                row.createCell(2).setCellValue(mRev.doubleValue());
                row.getCell(2).setCellStyle(cStyle);

                row.createCell(3).setCellValue(cumRev.doubleValue());
                row.getCell(3).setCellStyle(cStyle);
            }

            Row s2Total = sheet2.createRow(rIdx2);
            s2Total.setHeightInPoints(22);
            Cell s2L0 = s2Total.createCell(0);
            s2L0.setCellValue("Full Year Total");
            s2L0.setCellStyle(totalLabel);
            Cell s2L1 = s2Total.createCell(1);
            s2L1.setCellValue(paidSubs.size());
            s2L1.setCellStyle(totalLabel);
            Cell s2Val = s2Total.createCell(2);
            s2Val.setCellValue(grandTotal.doubleValue());
            s2Val.setCellStyle(totalValue);
            Cell s2Cum = s2Total.createCell(3);
            s2Cum.setCellValue(grandTotal.doubleValue());
            s2Cum.setCellStyle(totalValue);

            for (int i = 0; i < 6; i++) sheet1.autoSizeColumn(i);
            for (int i = 0; i < 4; i++) sheet2.autoSizeColumn(i);

            wb.write(baos);
            return baos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate Revenue Report Excel: " + e.getMessage(), e);
        }
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // 7. SUPER ADMIN: SCHOOLS PERFORMANCE REPORT
    // ─────────────────────────────────────────────────────────────────────────────
    public byte[] generateSchoolsPerformanceReport(Integer month, Integer year, String format) {
        List<Payment> monthPayments = paymentRepository.findByMonthAndYear(month, year).stream()
                .filter(p -> "PAID".equalsIgnoreCase(p.getStatus()))
                .collect(Collectors.toList());
        List<School> schools = schoolRepository.findAll();

        List<SchoolPerformanceItem> perfList = computeSchoolsPerformance(month, year, schools, monthPayments);
        // Sorted by collection rate descending (rule: non-negotiable)
        perfList.sort((a, b) -> Double.compare(b.collectionRate, a.collectionRate));

        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            IndexedColorMap colorMap = wb.getStylesSource().getIndexedColors();
            CellStyle headerNavy = createHeaderStyle(wb, true, colorMap);
            CellStyle regEven = createDataRowStyle(wb, false, false, colorMap);
            CellStyle regOdd = createDataRowStyle(wb, true, false, colorMap);
            CellStyle currEven = createDataRowStyle(wb, false, true, colorMap);
            CellStyle currOdd = createDataRowStyle(wb, true, true, colorMap);
            CellStyle totalLabel = createTotalLabelStyle(wb, colorMap);
            CellStyle totalValue = createTotalValueStyle(wb, colorMap);

            CalendarType calType = CalendarType.ETHIOPIAN;
            String monthName = EthiopianCalendarUtil.getMonthName(month, calType, "en");

            XSSFSheet sheet = wb.createSheet("Schools Performance");
            sheet.setDisplayGridlines(true);
            buildHeaderBlock(sheet, "Platform", "All Schools Collection Performance",
                    monthName + " " + year + " · Ranked by Collection Rate (Descending)", wb, colorMap, 8);

            String[] headers = {"#", "School", "Total Students", "Active", "Paid This Month", "Unpaid", "Collection Rate", "Subscription Status"};
            buildTableHeader(sheet, 4, headers, headerNavy);

            int rIdx = 5;
            int totalActiveStudents = 0;
            int totalPaidStudents = 0;
            int totalUnpaidStudents = 0;
            BigDecimal totalCollected = BigDecimal.ZERO;

            for (int i = 0; i < perfList.size(); i++) {
                SchoolPerformanceItem item = perfList.get(i);
                totalActiveStudents += item.activeStudents;
                totalPaidStudents += item.paidStudents;
                totalUnpaidStudents += item.unpaidStudents;
                totalCollected = totalCollected.add(item.collected);

                boolean isOdd = (i % 2 == 1);
                CellStyle rStyle = isOdd ? regOdd : regEven;

                Row row = sheet.createRow(rIdx++);
                row.setHeightInPoints(20);

                row.createCell(0).setCellValue(i + 1);
                row.getCell(0).setCellStyle(rStyle);

                row.createCell(1).setCellValue(item.schoolName);
                row.getCell(1).setCellStyle(rStyle);

                row.createCell(2).setCellValue(item.totalStudents);
                row.getCell(2).setCellStyle(rStyle);

                row.createCell(3).setCellValue(item.activeStudents);
                row.getCell(3).setCellStyle(rStyle);

                row.createCell(4).setCellValue(item.paidStudents);
                row.getCell(4).setCellStyle(rStyle);

                row.createCell(5).setCellValue(item.unpaidStudents);
                row.getCell(5).setCellStyle(rStyle);

                row.createCell(6).setCellValue(item.collectionRate + "%");
                row.getCell(6).setCellStyle(rStyle);

                row.createCell(7).setCellValue(item.subscriptionStatus);
                row.getCell(7).setCellStyle(rStyle);
            }

            Row totalRow = sheet.createRow(rIdx);
            totalRow.setHeightInPoints(22);
            Cell t0 = totalRow.createCell(0);
            t0.setCellValue("All Schools Combined");
            t0.setCellStyle(totalLabel);
            Cell t1 = totalRow.createCell(1);
            t1.setCellStyle(totalLabel);
            sheet.addMergedRegion(new CellRangeAddress(rIdx, rIdx, 0, 1));
            Cell t2 = totalRow.createCell(2);
            t2.setCellValue(perfList.stream().mapToInt(p -> p.totalStudents).sum());
            t2.setCellStyle(totalLabel);
            Cell t3 = totalRow.createCell(3);
            t3.setCellValue(totalActiveStudents);
            t3.setCellStyle(totalLabel);
            Cell t4 = totalRow.createCell(4);
            t4.setCellValue(totalPaidStudents);
            t4.setCellStyle(totalLabel);
            Cell t5 = totalRow.createCell(5);
            t5.setCellValue(totalUnpaidStudents);
            t5.setCellStyle(totalLabel);
            Cell t6 = totalRow.createCell(6);
            t6.setCellStyle(totalLabel);
            Cell t7 = totalRow.createCell(7);
            t7.setCellStyle(totalLabel);

            for (int i = 0; i < 8; i++) sheet.autoSizeColumn(i);

            wb.write(baos);
            return baos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate Schools Performance Excel: " + e.getMessage(), e);
        }
    }

    private static class SchoolPerformanceItem {
        final Long schoolId;
        final String schoolName;
        final int totalStudents;
        final int activeStudents;
        final int paidStudents;
        final int unpaidStudents;
        final BigDecimal expected;
        final BigDecimal collected;
        final double collectionRate;
        final String subscriptionStatus;

        SchoolPerformanceItem(Long schoolId, String schoolName, int totalStudents, int activeStudents,
                              int paidStudents, int unpaidStudents, BigDecimal expected, BigDecimal collected,
                              double collectionRate, String subscriptionStatus) {
            this.schoolId = schoolId;
            this.schoolName = schoolName;
            this.totalStudents = totalStudents;
            this.activeStudents = activeStudents;
            this.paidStudents = paidStudents;
            this.unpaidStudents = unpaidStudents;
            this.expected = expected;
            this.collected = collected;
            this.collectionRate = collectionRate;
            this.subscriptionStatus = subscriptionStatus;
        }
    }

    private List<SchoolPerformanceItem> computeSchoolsPerformance(Integer month, Integer year,
                                                                 List<School> schools, List<Payment> monthPayments) {
        List<SchoolPerformanceItem> result = new ArrayList<>();

        for (School s : schools) {
            List<Student> allStudents = studentRepository.findBySchoolId(s.getId());
            List<Student> activeStudents = studentRepository.findBySchoolIdAndIsActiveTrue(s.getId());
            List<FeeType> activeFees = feeTypeRepository.findBySchoolIdAndIsActiveTrue(s.getId());

            BigDecimal expected = BigDecimal.ZERO;
            for (Student st : activeStudents) {
                boolean hasBus = Boolean.TRUE.equals(st.getHasBus());
                for (FeeType ft : activeFees) {
                    if (hasBus || !"BUS".equalsIgnoreCase(ft.getType())) {
                        if (ft.getAmount() != null) expected = expected.add(ft.getAmount());
                    }
                }
            }

            List<Payment> sPayments = monthPayments.stream()
                    .filter(p -> p.getSchool() != null && s.getId().equals(p.getSchool().getId()))
                    .collect(Collectors.toList());

            BigDecimal collected = sPayments.stream()
                    .map(Payment::getAmount)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            double rate = expected.compareTo(BigDecimal.ZERO) > 0
                    ? Math.min(100.0, Math.round((collected.doubleValue() / expected.doubleValue()) * 1000.0) / 10.0)
                    : 0.0;

            Set<Long> paidStudentIds = sPayments.stream()
                    .filter(p -> p.getStudent() != null)
                    .map(p -> p.getStudent().getId())
                    .collect(Collectors.toSet());

            int paidCount = paidStudentIds.size();
            int unpaidCount = Math.max(0, activeStudents.size() - paidCount);

            result.add(new SchoolPerformanceItem(
                    s.getId(),
                    s.getName(),
                    allStudents.size(),
                    activeStudents.size(),
                    paidCount,
                    unpaidCount,
                    expected,
                    collected,
                    rate,
                    s.getSubscriptionStatus() != null ? s.getSubscriptionStatus() : "TRIAL"
            ));
        }

        return result;
    }

    public byte[] generatePlatformFeeSummaryExcel(List<PlatformFeeSummaryDto> summaryList, int month, int year) {
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            XSSFSheet sheet = wb.createSheet("Platform Fees");
            sheet.setDisplayGridlines(true);

            IndexedColorMap colorMap = wb.getStylesSource().getIndexedColors();

            // Title style
            XSSFCellStyle titleStyle = wb.createCellStyle();
            XSSFFont titleFont = wb.createFont();
            titleFont.setBold(true);
            titleFont.setFontHeightInPoints((short) 14);
            titleFont.setColor(new XSSFColor(new byte[]{(byte) 0x1B, (byte) 0x2A, (byte) 0x4A}, colorMap));
            titleStyle.setFont(titleFont);

            // Header style
            XSSFCellStyle headerStyle = wb.createCellStyle();
            XSSFFont headerFont = wb.createFont();
            headerFont.setBold(true);
            headerFont.setColor(new XSSFColor(new byte[]{(byte) 0xFF, (byte) 0xFF, (byte) 0xFF}, colorMap));
            headerStyle.setFont(headerFont);
            headerStyle.setFillForegroundColor(new XSSFColor(new byte[]{(byte) 0x1B, (byte) 0x2A, (byte) 0x4A}, colorMap));
            headerStyle.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            headerStyle.setAlignment(HorizontalAlignment.CENTER);

            // Data style
            XSSFCellStyle dataStyle = wb.createCellStyle();
            XSSFFont dataFont = wb.createFont();
            dataFont.setFontHeightInPoints((short) 10);
            dataStyle.setFont(dataFont);

            // Currency style
            XSSFCellStyle currencyStyle = wb.createCellStyle();
            currencyStyle.setFont(dataFont);
            currencyStyle.setAlignment(HorizontalAlignment.RIGHT);
            DataFormat df = wb.createDataFormat();
            currencyStyle.setDataFormat(df.getFormat("#,##0.00"));

            // Total style
            XSSFCellStyle totalStyle = wb.createCellStyle();
            XSSFFont totalFont = wb.createFont();
            totalFont.setBold(true);
            totalStyle.setFont(totalFont);
            totalStyle.setAlignment(HorizontalAlignment.RIGHT);
            totalStyle.setDataFormat(df.getFormat("#,##0.00"));
            totalStyle.setBorderTop(BorderStyle.THIN);
            totalStyle.setBorderBottom(BorderStyle.DOUBLE);

            // Row 0: Title
            Row titleRow = sheet.createRow(0);
            Cell titleCell = titleRow.createCell(0);
            String monthName = Month.of(Math.max(1, Math.min(12, month))).getDisplayName(TextStyle.FULL, Locale.ENGLISH);
            titleCell.setCellValue(String.format("SchoolPay — Platform Fee Summary (%s %d)", monthName, year));
            titleCell.setCellStyle(titleStyle);
            sheet.addMergedRegion(new CellRangeAddress(0, 0, 0, 4));

            // Row 2: Headers
            String[] headers = {"School ID", "School Name", "Fee Mode", "Transactions", "Platform Fee (ETB)"};
            Row headerRow = sheet.createRow(2);
            for (int i = 0; i < headers.length; i++) {
                Cell cell = headerRow.createCell(i);
                cell.setCellValue(headers[i]);
                cell.setCellStyle(headerStyle);
            }

            int rowIdx = 3;
            long grandTransactions = 0;
            BigDecimal grandTotalFee = BigDecimal.ZERO;

            for (PlatformFeeSummaryDto item : summaryList) {
                Row row = sheet.createRow(rowIdx++);
                Cell c0 = row.createCell(0);
                c0.setCellValue(item.getSchoolId());
                c0.setCellStyle(dataStyle);

                Cell c1 = row.createCell(1);
                c1.setCellValue(item.getSchoolName() != null ? item.getSchoolName() : "");
                c1.setCellStyle(dataStyle);

                Cell c2 = row.createCell(2);
                c2.setCellValue(item.getFeeMode() != null ? item.getFeeMode().name() : "NONE");
                c2.setCellStyle(dataStyle);

                Cell c3 = row.createCell(3);
                c3.setCellValue(item.getTransactionCount() != null ? item.getTransactionCount() : 0);
                c3.setCellStyle(dataStyle);

                Cell c4 = row.createCell(4);
                double feeVal = item.getTotalFee() != null ? item.getTotalFee().doubleValue() : 0.0;
                c4.setCellValue(feeVal);
                c4.setCellStyle(currencyStyle);

                grandTransactions += (item.getTransactionCount() != null ? item.getTransactionCount() : 0);
                grandTotalFee = grandTotalFee.add(item.getTotalFee() != null ? item.getTotalFee() : BigDecimal.ZERO);
            }

            // Total row
            Row totalRow = sheet.createRow(rowIdx);
            Cell tLabel = totalRow.createCell(1);
            tLabel.setCellValue("Total");
            tLabel.setCellStyle(totalStyle);

            Cell tTx = totalRow.createCell(3);
            tTx.setCellValue(grandTransactions);
            tTx.setCellStyle(totalStyle);

            Cell tFee = totalRow.createCell(4);
            tFee.setCellValue(grandTotalFee.doubleValue());
            tFee.setCellStyle(totalStyle);

            for (int i = 0; i < headers.length; i++) {
                sheet.autoSizeColumn(i);
            }

            wb.write(baos);
            return baos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate platform fee Excel report: " + e.getMessage(), e);
        }
    }

    public byte[] generateFeeStatementReport(Long schoolId, Integer month, Integer year, String format) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found: " + schoolId));
        int targetMonth = month != null ? month : com.schoolpay.fee.DueDateCalculator.getTodayInAddis().getMonthValue();
        int targetYear = year != null ? year : com.schoolpay.fee.DueDateCalculator.getTodayInAddis().getYear();

        List<com.schoolpay.model.PlatformFeeLedger> ledger = platformFeeLedgerRepository != null
                ? platformFeeLedgerRepository.findBySchoolIdAndMonthAndYear(schoolId, targetYear, targetMonth)
                : Collections.emptyList();

        if ("pdf".equalsIgnoreCase(format)) {
            return buildFeeStatementPdf(school, targetMonth, targetYear, ledger);
        } else {
            return buildFeeStatementExcel(school, targetMonth, targetYear, ledger);
        }
    }

    private byte[] buildFeeStatementPdf(School school, int month, int year, List<com.schoolpay.model.PlatformFeeLedger> ledger) {
        try {
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            Document document = new Document(PageSize.A4, 30, 30, 30, 30);
            PdfWriter.getInstance(document, baos);
            document.open();

            float usableWidth = PageSize.A4.getWidth() - 60;
            String monthName = Month.of(Math.max(1, Math.min(12, month))).getDisplayName(TextStyle.FULL, Locale.ENGLISH);
            document.add(pdfBuilder.createHeaderBand(
                    school.getName(), "Platform Fee Statement", monthName + " " + year, usableWidth));
            document.add(new Paragraph(" "));

            String[] headers = {"Date", "Tx Ref", "Payment (ETB)", "Fee Mode", "Platform Fee (ETB)", "Status"};
            float[] widths = {2.2f, 2.5f, 1.8f, 2f, 1.8f, 1.5f};
            PdfPTable table = pdfBuilder.createDataTable(headers, widths);

            DateTimeFormatter dtf = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
            BigDecimal grandTotalFee = BigDecimal.ZERO;
            int rowIdx = 0;

            for (com.schoolpay.model.PlatformFeeLedger entry : ledger) {
                String dateStr = entry.getCreatedAt() != null ? entry.getCreatedAt().format(dtf) : "-";
                String txRef = (entry.getPayment() != null && entry.getPayment().getTxRef() != null)
                        ? entry.getPayment().getTxRef() : "-";
                String paymentAmt = (entry.getPayment() != null && entry.getPayment().getAmount() != null)
                        ? String.format("%,.2f", entry.getPayment().getAmount()) : "0.00";
                String modeStr = entry.getMode() != null ? entry.getMode().name() : "-";
                BigDecimal fee = entry.getFeeAmount() != null ? entry.getFeeAmount() : BigDecimal.ZERO;
                String feeStr = String.format("%,.2f", fee);
                String statusStr = entry.getStatus() != null ? entry.getStatus().name() : "-";

                pdfBuilder.addDataRow(table, new String[]{dateStr, txRef, paymentAmt, modeStr, feeStr, statusStr}, rowIdx++);
                grandTotalFee = grandTotalFee.add(fee);
            }

            pdfBuilder.addTotalRow(table, "Total Platform Fees", String.format("%,.2f ETB", grandTotalFee), headers.length);
            document.add(table);
            document.close();
            return baos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate fee statement PDF: " + e.getMessage(), e);
        }
    }

    private byte[] buildFeeStatementExcel(School school, int month, int year, List<com.schoolpay.model.PlatformFeeLedger> ledger) {
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            XSSFSheet sheet = wb.createSheet("Fee Statement");
            sheet.setDisplayGridlines(true);

            IndexedColorMap colorMap = wb.getStylesSource().getIndexedColors();

            // Title style
            XSSFCellStyle titleStyle = wb.createCellStyle();
            XSSFFont titleFont = wb.createFont();
            titleFont.setBold(true);
            titleFont.setFontHeightInPoints((short) 13);
            titleFont.setColor(new XSSFColor(new byte[]{(byte) 0x1B, (byte) 0x2A, (byte) 0x4A}, colorMap));
            titleStyle.setFont(titleFont);

            // Subtitle style
            XSSFCellStyle subStyle = wb.createCellStyle();
            XSSFFont subFont = wb.createFont();
            subFont.setFontHeightInPoints((short) 10);
            subFont.setColor(new XSSFColor(new byte[]{(byte) 0x64, (byte) 0x74, (byte) 0x8B}, colorMap));
            subStyle.setFont(subFont);

            // Header style
            XSSFCellStyle headerStyle = wb.createCellStyle();
            XSSFFont headerFont = wb.createFont();
            headerFont.setBold(true);
            headerFont.setColor(new XSSFColor(new byte[]{(byte) 0xFF, (byte) 0xFF, (byte) 0xFF}, colorMap));
            headerStyle.setFont(headerFont);
            headerStyle.setFillForegroundColor(new XSSFColor(new byte[]{(byte) 0x1B, (byte) 0x2A, (byte) 0x4A}, colorMap));
            headerStyle.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            headerStyle.setAlignment(HorizontalAlignment.CENTER);

            // Data style
            XSSFCellStyle dataStyle = wb.createCellStyle();
            XSSFFont dataFont = wb.createFont();
            dataFont.setFontHeightInPoints((short) 10);
            dataStyle.setFont(dataFont);

            // Currency style
            XSSFCellStyle currencyStyle = wb.createCellStyle();
            currencyStyle.setFont(dataFont);
            currencyStyle.setAlignment(HorizontalAlignment.RIGHT);
            DataFormat df = wb.createDataFormat();
            currencyStyle.setDataFormat(df.getFormat("#,##0.00"));

            // Total style
            XSSFCellStyle totalStyle = wb.createCellStyle();
            XSSFFont totalFont = wb.createFont();
            totalFont.setBold(true);
            totalStyle.setFont(totalFont);
            totalStyle.setAlignment(HorizontalAlignment.RIGHT);
            totalStyle.setDataFormat(df.getFormat("#,##0.00"));
            totalStyle.setBorderTop(BorderStyle.THIN);
            totalStyle.setBorderBottom(BorderStyle.DOUBLE);

            // Row 0: Title
            Row titleRow = sheet.createRow(0);
            Cell titleCell = titleRow.createCell(0);
            String monthName = Month.of(Math.max(1, Math.min(12, month))).getDisplayName(TextStyle.FULL, Locale.ENGLISH);
            titleCell.setCellValue(String.format("SchoolPay — Platform Fee Statement (%s %d)", monthName, year));
            titleCell.setCellStyle(titleStyle);
            sheet.addMergedRegion(new CellRangeAddress(0, 0, 0, 5));

            // Row 1: School Name
            Row subRow = sheet.createRow(1);
            Cell subCell = subRow.createCell(0);
            subCell.setCellValue("School: " + school.getName());
            subCell.setCellStyle(subStyle);
            sheet.addMergedRegion(new CellRangeAddress(1, 1, 0, 5));

            // Row 3: Headers
            String[] headers = {"Date", "Transaction Ref", "Payment Amount (ETB)", "Fee Mode", "Platform Fee (ETB)", "Status"};
            Row headerRow = sheet.createRow(3);
            for (int i = 0; i < headers.length; i++) {
                Cell cell = headerRow.createCell(i);
                cell.setCellValue(headers[i]);
                cell.setCellStyle(headerStyle);
            }

            int rowIdx = 4;
            BigDecimal grandTotalFee = BigDecimal.ZERO;
            DateTimeFormatter dtf = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

            for (com.schoolpay.model.PlatformFeeLedger entry : ledger) {
                Row row = sheet.createRow(rowIdx++);

                Cell c0 = row.createCell(0);
                c0.setCellValue(entry.getCreatedAt() != null ? entry.getCreatedAt().format(dtf) : "-");
                c0.setCellStyle(dataStyle);

                Cell c1 = row.createCell(1);
                c1.setCellValue(entry.getPayment() != null && entry.getPayment().getTxRef() != null ? entry.getPayment().getTxRef() : "-");
                c1.setCellStyle(dataStyle);

                Cell c2 = row.createCell(2);
                double pAmt = (entry.getPayment() != null && entry.getPayment().getAmount() != null)
                        ? entry.getPayment().getAmount().doubleValue() : 0.0;
                c2.setCellValue(pAmt);
                c2.setCellStyle(currencyStyle);

                Cell c3 = row.createCell(3);
                c3.setCellValue(entry.getMode() != null ? entry.getMode().name() : "-");
                c3.setCellStyle(dataStyle);

                Cell c4 = row.createCell(4);
                double feeVal = entry.getFeeAmount() != null ? entry.getFeeAmount().doubleValue() : 0.0;
                c4.setCellValue(feeVal);
                c4.setCellStyle(currencyStyle);
                grandTotalFee = grandTotalFee.add(entry.getFeeAmount() != null ? entry.getFeeAmount() : BigDecimal.ZERO);

                Cell c5 = row.createCell(5);
                c5.setCellValue(entry.getStatus() != null ? entry.getStatus().name() : "-");
                c5.setCellStyle(dataStyle);
            }

            // Total row
            Row totalRow = sheet.createRow(rowIdx);
            Cell tLabel = totalRow.createCell(3);
            tLabel.setCellValue("Total");
            tLabel.setCellStyle(totalStyle);

            Cell tFee = totalRow.createCell(4);
            tFee.setCellValue(grandTotalFee.doubleValue());
            tFee.setCellStyle(totalStyle);

            for (int i = 0; i < headers.length; i++) {
                sheet.autoSizeColumn(i);
            }

            wb.write(baos);
            return baos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate fee statement Excel: " + e.getMessage(), e);
        }
    }
}

