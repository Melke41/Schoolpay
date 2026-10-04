package com.schoolpay.service;

import com.schoolpay.dto.*;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.Admin;
import com.schoolpay.model.FeeType;
import com.schoolpay.model.Payment;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.repository.FeeTypeRepository;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentRepository;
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

@Service
@RequiredArgsConstructor
public class ReportService {

    private final SchoolRepository schoolRepository;
    private final AdminRepository adminRepository;
    private final PaymentRepository paymentRepository;
    private final StudentRepository studentRepository;
    private final FeeTypeRepository feeTypeRepository;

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

        String monthName = Month.of(month).getDisplayName(TextStyle.FULL, Locale.ENGLISH);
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
            BigDecimal totalOutstanding = BigDecimal.ZERO;

            for (FeeType ft : activeFeeTypes) {
                boolean paid = paidPayments.stream().anyMatch(p ->
                        p.getStudent() != null && p.getStudent().getId().equals(student.getId()) &&
                        p.getFeeType() != null && p.getFeeType().getId().equals(ft.getId())
                );

                if (!paid) {
                    unpaidFeeTypes.add(ft.getName());
                    if (ft.getAmount() != null) {
                        totalOutstanding = totalOutstanding.add(ft.getAmount());
                    }
                }
            }

            if (!unpaidFeeTypes.isEmpty()) {
                outstandingStudents.add(OutstandingStudent.builder()
                        .studentName(student.getFullName())
                        .grade(student.getGrade())
                        .parentName(student.getParentName())
                        .parentPhone(student.getParentPhone())
                        .unpaidFeeTypes(unpaidFeeTypes)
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
}
