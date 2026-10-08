package com.schoolpay.service;

import com.lowagie.text.*;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import com.lowagie.text.pdf.draw.LineSeparator;
import com.schoolpay.dto.ReceiptData;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.model.Payment;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.model.FeeType;
import com.schoolpay.repository.PaymentRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.LocalDateTime;
import java.time.Month;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class ReceiptService {

    private final PaymentRepository paymentRepository;

    public byte[] generateReceipt(Long paymentId, Long schoolId) {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment not found"));

        if (payment.getSchool() == null || !payment.getSchool().getId().equals(schoolId)) {
            throw new TenantAccessException("Access denied for this payment");
        }

        School school = payment.getSchool();
        Student student = payment.getStudent();
        FeeType feeType = payment.getFeeType();

        int monthVal = payment.getMonth() != null ? payment.getMonth() : 1;
        String monthName = Month.of(monthVal).getDisplayName(TextStyle.FULL, Locale.ENGLISH);
        String receiptNumber = String.format("SP-%d-%06d", payment.getYear() != null ? payment.getYear() : 2025, payment.getId());

        String academicYear = (feeType != null && feeType.getAcademicYear() != null && !feeType.getAcademicYear().isEmpty())
                ? feeType.getAcademicYear()
                : (payment.getYear() + "-" + (payment.getYear() + 1));

        ReceiptData data = ReceiptData.builder()
                .paymentId(payment.getId())
                .receiptNumber(receiptNumber)
                .amount(payment.getAmount())
                .feeTypeName(feeType != null ? feeType.getName() : "N/A")
                .feeTypeType(feeType != null ? feeType.getType() : "N/A")
                .paymentMethod(payment.getPaymentMethod() != null ? payment.getPaymentMethod() : "CASH")
                .monthName(monthName)
                .year(payment.getYear())
                .paidAt(payment.getPaidAt() != null ? payment.getPaidAt() : payment.getCreatedAt())
                .recordedByName(payment.getRecordedBy() != null ? payment.getRecordedBy().getName() : null)
                .academicYear(academicYear)
                .schoolName(school != null ? school.getName() : "SchoolPay Partner School")
                .schoolAddress(school != null ? school.getAddress() : null)
                .schoolPhone(school != null ? school.getPhone() : null)
                .studentName(student != null ? student.getFullName() : "N/A")
                .studentGrade(student != null ? student.getGrade() : "N/A")
                .parentName(student != null ? student.getParentName() : "N/A")
                .parentPhone(student != null ? student.getParentPhone() : "N/A")
                .build();

        try {
            return generatePdf(data);
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate PDF receipt: " + e.getMessage(), e);
        }
    }

    public byte[] generateReceiptForParent(Long paymentId, Long parentId) {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment not found"));

        if (payment.getStudent() == null || payment.getStudent().getParent() == null
                || !payment.getStudent().getParent().getId().equals(parentId)) {
            throw new TenantAccessException("You do not have access to this payment receipt");
        }

        School school = payment.getSchool();
        Student student = payment.getStudent();
        FeeType feeType = payment.getFeeType();

        int monthVal = payment.getMonth() != null ? payment.getMonth() : 1;
        String monthName = Month.of(monthVal).getDisplayName(TextStyle.FULL, Locale.ENGLISH);
        String receiptNumber = String.format("SP-%d-%06d", payment.getYear() != null ? payment.getYear() : 2025, payment.getId());

        String academicYear = (feeType != null && feeType.getAcademicYear() != null && !feeType.getAcademicYear().isEmpty())
                ? feeType.getAcademicYear()
                : (payment.getYear() + "-" + (payment.getYear() + 1));

        ReceiptData data = ReceiptData.builder()
                .paymentId(payment.getId())
                .receiptNumber(receiptNumber)
                .amount(payment.getAmount())
                .feeTypeName(feeType != null ? feeType.getName() : "N/A")
                .feeTypeType(feeType != null ? feeType.getType() : "N/A")
                .paymentMethod(payment.getPaymentMethod() != null ? payment.getPaymentMethod() : "CASH")
                .monthName(monthName)
                .year(payment.getYear())
                .paidAt(payment.getPaidAt() != null ? payment.getPaidAt() : payment.getCreatedAt())
                .recordedByName(payment.getRecordedBy() != null ? payment.getRecordedBy().getName() : null)
                .academicYear(academicYear)
                .schoolName(school != null ? school.getName() : "SchoolPay Partner School")
                .schoolAddress(school != null ? school.getAddress() : null)
                .schoolPhone(school != null ? school.getPhone() : null)
                .studentName(student != null ? student.getFullName() : "N/A")
                .studentGrade(student != null ? student.getGrade() : "N/A")
                .parentName(student != null ? student.getParentName() : "N/A")
                .parentPhone(student != null ? student.getParentPhone() : "N/A")
                .build();

        try {
            return generatePdf(data);
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate PDF receipt: " + e.getMessage(), e);
        }
    }

    public byte[] generatePdf(ReceiptData data) throws Exception {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();

        // A5 page size (420 x 595 pt)
        Rectangle pageSize = new Rectangle(420, 595);
        Document document = new Document(pageSize, 30, 30, 30, 30);
        PdfWriter.getInstance(document, baos);
        document.open();

        // Colors
        Color NAVY = new Color(10, 22, 40);
        Color BLUE = new Color(26, 86, 219);
        Color LIGHT_GRAY = new Color(248, 250, 252);

        // Fonts
        Font headerFont = new Font(Font.HELVETICA, 16, Font.BOLD, Color.WHITE);
        Font subHeaderFont = new Font(Font.HELVETICA, 9, Font.NORMAL, new Color(200, 220, 255));
        Font sectionLabelFont = new Font(Font.HELVETICA, 7, Font.BOLD, new Color(100, 116, 139));
        Font bodyFont = new Font(Font.HELVETICA, 10, Font.NORMAL, NAVY);
        Font bodyBoldFont = new Font(Font.HELVETICA, 10, Font.BOLD, NAVY);
        Font amountFont = new Font(Font.HELVETICA, 16, Font.BOLD, BLUE);
        Font footerFont = new Font(Font.HELVETICA, 8, Font.NORMAL, new Color(148, 163, 184));

        float usableWidth = pageSize.getWidth() - 60;

        // ── HEADER BAND ──────────────────────────────────────────────────
        PdfPTable header = new PdfPTable(1);
        header.setWidthPercentage(100);
        PdfPCell headerCell = new PdfPCell();
        headerCell.setBackgroundColor(BLUE);
        headerCell.setPadding(16);
        headerCell.setBorder(Rectangle.NO_BORDER);

        Paragraph headerTitle = new Paragraph("SchoolPay", headerFont);
        headerTitle.setAlignment(Element.ALIGN_LEFT);
        headerCell.addElement(headerTitle);

        Paragraph headerSub = new Paragraph("Digital Payment Receipt", subHeaderFont);
        headerSub.setAlignment(Element.ALIGN_LEFT);
        headerCell.addElement(headerSub);

        header.addCell(headerCell);
        document.add(header);
        document.add(new Paragraph(" "));

        // ── RECEIPT META ─────────────────────────────────────────────────
        addSectionLabel(document, "RECEIPT DETAILS", sectionLabelFont);
        addKeyValue(document, "Receipt No:", data.getReceiptNumber(), bodyFont, bodyBoldFont, usableWidth);
        addKeyValue(document, "Date:", formatDateTime(data.getPaidAt()), bodyFont, bodyFont, usableWidth);
        addDivider(document, usableWidth);

        // ── SCHOOL ───────────────────────────────────────────────────────
        addSectionLabel(document, "SCHOOL", sectionLabelFont);
        document.add(new Paragraph(data.getSchoolName(), bodyBoldFont));
        String schoolDetail = "";
        if (data.getSchoolAddress() != null && !data.getSchoolAddress().isEmpty()) {
            schoolDetail += data.getSchoolAddress();
        }
        if (data.getSchoolPhone() != null && !data.getSchoolPhone().isEmpty()) {
            schoolDetail += (schoolDetail.isEmpty() ? "" : " · ") + data.getSchoolPhone();
        }
        if (!schoolDetail.isEmpty()) {
            document.add(new Paragraph(schoolDetail, bodyFont));
        }
        addDivider(document, usableWidth);

        // ── STUDENT ──────────────────────────────────────────────────────
        addSectionLabel(document, "STUDENT", sectionLabelFont);
        document.add(new Paragraph(data.getStudentName(), bodyBoldFont));
        document.add(new Paragraph(data.getStudentGrade() + " · Parent: " + data.getParentName(), bodyFont));
        addDivider(document, usableWidth);

        // ── PAYMENT DETAILS ──────────────────────────────────────────────
        addSectionLabel(document, "PAYMENT DETAILS", sectionLabelFont);
        addKeyValue(document, "Fee Type:", data.getFeeTypeName(), bodyFont, bodyFont, usableWidth);
        addKeyValue(document, "Period:", data.getMonthName() + " " + data.getYear(), bodyFont, bodyFont, usableWidth);
        addKeyValue(document, "Academic Year:", data.getAcademicYear(), bodyFont, bodyFont, usableWidth);
        addKeyValue(document, "Method:", data.getPaymentMethod(), bodyFont, bodyFont, usableWidth);
        if (data.getRecordedByName() != null && !data.getRecordedByName().isEmpty()) {
            addKeyValue(document, "Recorded by:", data.getRecordedByName(), bodyFont, bodyFont, usableWidth);
        }
        document.add(new Paragraph(" "));

        // ── AMOUNT BOX ───────────────────────────────────────────────────
        PdfPTable amountBox = new PdfPTable(2);
        amountBox.setWidthPercentage(100);
        amountBox.setWidths(new float[]{60, 40});

        PdfPCell labelCell = new PdfPCell(new Phrase("AMOUNT PAID", sectionLabelFont));
        labelCell.setBackgroundColor(LIGHT_GRAY);
        labelCell.setPadding(12);
        labelCell.setBorder(Rectangle.NO_BORDER);
        labelCell.setVerticalAlignment(Element.ALIGN_MIDDLE);

        PdfPCell amountCell = new PdfPCell(new Phrase("ETB " + formatAmount(data.getAmount()), amountFont));
        amountCell.setBackgroundColor(LIGHT_GRAY);
        amountCell.setPadding(12);
        amountCell.setBorder(Rectangle.NO_BORDER);
        amountCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
        amountCell.setVerticalAlignment(Element.ALIGN_MIDDLE);

        amountBox.addCell(labelCell);
        amountBox.addCell(amountCell);
        document.add(amountBox);
        document.add(new Paragraph(" "));

        // ── FOOTER ───────────────────────────────────────────────────────
        Paragraph footer1 = new Paragraph(
                "This receipt is official proof of payment. Keep it for your records.", footerFont);
        footer1.setAlignment(Element.ALIGN_CENTER);
        document.add(footer1);

        Paragraph footer2 = new Paragraph("Powered by SchoolPay", footerFont);
        footer2.setAlignment(Element.ALIGN_CENTER);
        document.add(footer2);

        document.close();
        return baos.toByteArray();
    }

    private void addSectionLabel(Document doc, String text, Font font) throws DocumentException {
        Paragraph p = new Paragraph(text, font);
        p.setSpacingBefore(8);
        p.setSpacingAfter(4);
        doc.add(p);
    }

    private void addKeyValue(Document doc, String key, String value, Font keyFont, Font valueFont, float width) throws DocumentException {
        PdfPTable t = new PdfPTable(2);
        t.setWidthPercentage(100);
        t.setWidths(new float[]{35, 65});

        PdfPCell k = new PdfPCell(new Phrase(key, keyFont));
        k.setBorder(Rectangle.NO_BORDER);
        k.setPaddingBottom(4);

        PdfPCell v = new PdfPCell(new Phrase(value != null ? value : "-", valueFont));
        v.setBorder(Rectangle.NO_BORDER);
        v.setPaddingBottom(4);

        t.addCell(k);
        t.addCell(v);
        doc.add(t);
    }

    private void addDivider(Document doc, float width) throws DocumentException {
        LineSeparator line = new LineSeparator();
        line.setLineColor(new Color(226, 232, 240));
        line.setLineWidth(0.5f);
        Chunk lineChunk = new Chunk(line);
        Paragraph p = new Paragraph();
        p.add(lineChunk);
        p.setSpacingBefore(8);
        p.setSpacingAfter(8);
        doc.add(p);
    }

    private String formatDateTime(LocalDateTime dt) {
        if (dt == null) return "N/A";
        return dt.format(DateTimeFormatter.ofPattern("MMMM d, yyyy 'at' h:mm a"));
    }

    private String formatAmount(BigDecimal amount) {
        if (amount == null) return "0.00";
        NumberFormat nf = NumberFormat.getNumberInstance(Locale.US);
        nf.setMinimumFractionDigits(2);
        nf.setMaximumFractionDigits(2);
        return nf.format(amount);
    }
}
