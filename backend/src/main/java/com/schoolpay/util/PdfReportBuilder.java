package com.schoolpay.util;

import com.lowagie.text.*;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import org.springframework.stereotype.Component;

import java.awt.Color;

@Component
public class PdfReportBuilder {

    // Standard colors
    public static final Color NAVY = new Color(10, 22, 40);
    public static final Color BLUE = new Color(26, 86, 219);
    public static final Color LIGHT_BLUE = new Color(235, 242, 255);
    public static final Color GRAY = new Color(248, 250, 252);
    public static final Color ACCENT = new Color(0, 200, 150);

    // Standard fonts
    public Font titleFont() {
        return new Font(Font.HELVETICA, 16, Font.BOLD, Color.WHITE);
    }

    public Font headerFont() {
        return new Font(Font.HELVETICA, 10, Font.BOLD, Color.WHITE);
    }

    public Font bodyFont() {
        return new Font(Font.HELVETICA, 9, Font.NORMAL, NAVY);
    }

    public Font boldFont() {
        return new Font(Font.HELVETICA, 9, Font.BOLD, NAVY);
    }

    public Font smallFont() {
        return new Font(Font.HELVETICA, 8, Font.NORMAL, new Color(100, 116, 139));
    }

    // Create standard header band
    public PdfPTable createHeaderBand(
            String schoolName, String reportTitle, 
            String period, float pageWidth) {
        PdfPTable header = new PdfPTable(1);
        header.setWidthPercentage(100);
        
        PdfPCell cell = new PdfPCell();
        cell.setBackgroundColor(NAVY);
        cell.setPadding(16);
        cell.setBorder(Rectangle.NO_BORDER);
        
        cell.addElement(new Paragraph(
            "SchoolPay · Ethiopia", 
            new Font(Font.HELVETICA, 8, Font.NORMAL, new Color(148, 163, 184))));
        cell.addElement(new Paragraph(
            reportTitle, titleFont()));
        cell.addElement(new Paragraph(
            schoolName + " · " + period, 
            new Font(Font.HELVETICA, 10, Font.NORMAL, new Color(203, 213, 225))));
        
        header.addCell(cell);
        return header;
    }

    // Create standard data table
    public PdfPTable createDataTable(
            String[] headers, float[] widths) 
            throws DocumentException {
        PdfPTable table = new PdfPTable(headers.length);
        table.setWidthPercentage(100);
        if (widths != null && widths.length == headers.length) {
            table.setWidths(widths);
        }
        table.setSpacingBefore(10);
        
        for (String header : headers) {
            PdfPCell cell = new PdfPCell(new Phrase(header, headerFont()));
            cell.setBackgroundColor(NAVY);
            cell.setPadding(8);
            cell.setBorder(Rectangle.NO_BORDER);
            table.addCell(cell);
        }
        return table;
    }

    // Add alternating data row
    public void addDataRow(PdfPTable table, String[] values, int rowIndex) {
        Color bg = rowIndex % 2 == 0 ? GRAY : Color.WHITE;
        for (String value : values) {
            PdfPCell cell = new PdfPCell(new Phrase(value != null ? value : "-", bodyFont()));
            cell.setBackgroundColor(bg);
            cell.setPadding(7);
            cell.setBorder(Rectangle.NO_BORDER);
            cell.setBorderWidthBottom(0.3f);
            cell.setBorderColorBottom(new Color(226, 232, 240));
            table.addCell(cell);
        }
    }

    // Add total row
    public void addTotalRow(PdfPTable table, String label, String value, int colCount) {
        PdfPCell labelCell = new PdfPCell(new Phrase(label, boldFont()));
        labelCell.setColspan(Math.max(1, colCount - 1));
        labelCell.setBackgroundColor(LIGHT_BLUE);
        labelCell.setPadding(8);
        labelCell.setBorder(Rectangle.NO_BORDER);
        table.addCell(labelCell);
        
        PdfPCell valueCell = new PdfPCell(new Phrase(value, boldFont()));
        valueCell.setBackgroundColor(LIGHT_BLUE);
        valueCell.setPadding(8);
        valueCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
        valueCell.setBorder(Rectangle.NO_BORDER);
        table.addCell(valueCell);
    }
}
