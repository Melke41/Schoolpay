package com.schoolpay;

import com.schoolpay.dto.CsvImportResult;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.service.AuditLogService;
import com.schoolpay.service.CsvImportService;
import com.schoolpay.service.NotificationCenterService;
import com.schoolpay.util.InputSanitizer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.MockitoAnnotations;
import org.mockito.Spy;
import org.springframework.mock.web.MockMultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class CsvImportServiceTest {

    @Mock
    private StudentRepository studentRepository;

    @Mock
    private SchoolRepository schoolRepository;

    @Mock
    private NotificationCenterService notificationCenterService;

    @Mock
    private AuditLogService auditLogService;

    @Spy
    private InputSanitizer inputSanitizer = new InputSanitizer();

    @InjectMocks
    private CsvImportService csvImportService;

    private School testSchool;

    @BeforeEach
    void setUp() {
        MockitoAnnotations.openMocks(this);
        testSchool = new School();
        testSchool.setId(1L);
        testSchool.setName("Addis International Academy");

        when(schoolRepository.findById(1L)).thenReturn(Optional.of(testSchool));
    }

    @Test
    void testSuccessfulImportWithValidRows() throws IOException {
        String csv = "full_name,grade,parent_name,parent_phone,has_bus\n" +
                "Abebe Kebede,Grade 5,Kebede Alemu,0911111111,yes\n" +
                "Sara Tadesse,Grade 4,Tadesse Bekele,0922222222,no\n";

        MockMultipartFile file = new MockMultipartFile(
                "file", "students.csv", "text/csv", csv.getBytes(StandardCharsets.UTF_8));

        when(studentRepository.existsBySchoolIdAndFullNameAndParentPhone(anyLong(), anyString(), anyString()))
                .thenReturn(false);

        CsvImportResult result = csvImportService.importStudents(file, 1L, "0911000003");

        assertNotNull(result);
        assertEquals(2, result.getTotalRows());
        assertEquals(2, result.getSuccessCount());
        assertEquals(0, result.getErrorCount());
        assertEquals(0, result.getSkippedCount());
        assertEquals(2, result.getImportedNames().size());
        verify(studentRepository, times(2)).save(any(Student.class));
    }

    @Test
    void testDuplicateStudentsAreSkippedNotErrored() throws IOException {
        String csv = "full_name,grade,parent_name,parent_phone,has_bus\n" +
                "Abebe Kebede,Grade 5,Kebede Alemu,0911111111,yes\n" +
                "Sara Tadesse,Grade 4,Tadesse Bekele,0922222222,no\n";

        MockMultipartFile file = new MockMultipartFile(
                "file", "students.csv", "text/csv", csv.getBytes(StandardCharsets.UTF_8));

        // First student exists, second does not
        when(studentRepository.existsBySchoolIdAndFullNameAndParentPhone(1L, "Abebe Kebede", "0911111111"))
                .thenReturn(true);
        when(studentRepository.existsBySchoolIdAndFullNameAndParentPhone(1L, "Sara Tadesse", "0922222222"))
                .thenReturn(false);

        CsvImportResult result = csvImportService.importStudents(file, 1L, "0911000003");

        assertEquals(2, result.getTotalRows());
        assertEquals(1, result.getSuccessCount());
        assertEquals(1, result.getSkippedCount());
        assertEquals(0, result.getErrorCount());
        verify(studentRepository, times(1)).save(any(Student.class));
    }

    @Test
    void testFaultTolerantInvalidRowsDoNotBlockGoodRows() throws IOException {
        String csv = "full_name,grade,parent_name,parent_phone,has_bus\n" +
                "Abebe Kebede,Grade 5,Kebede Alemu,0911111111,yes\n" +
                "Invalid Row Missing Columns\n" +
                ",Grade 3,Parent Name,0911111111,no\n" +
                "Sara Tadesse,Grade 4,Tadesse Bekele,0922222222,no\n";

        MockMultipartFile file = new MockMultipartFile(
                "file", "students.csv", "text/csv", csv.getBytes(StandardCharsets.UTF_8));

        when(studentRepository.existsBySchoolIdAndFullNameAndParentPhone(anyLong(), anyString(), anyString()))
                .thenReturn(false);

        CsvImportResult result = csvImportService.importStudents(file, 1L, "0911000003");

        assertEquals(4, result.getTotalRows());
        assertEquals(2, result.getSuccessCount());
        assertEquals(2, result.getErrorCount());
        assertEquals(2, result.getErrors().size());
        assertEquals(2, result.getErrors().get(0).getRowNumber());
        assertEquals(3, result.getErrors().get(1).getRowNumber());
    }

    @Test
    void testEmptyFileThrowsException() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "empty.csv", "text/csv", new byte[0]);

        assertThrows(IllegalArgumentException.class, () ->
                csvImportService.importStudents(file, 1L, "0911000003"));
    }

    @Test
    void testInvalidHeaderThrowsException() {
        String csv = "wrong,header,columns,here\nval1,val2,val3,val4\n";
        MockMultipartFile file = new MockMultipartFile(
                "file", "wrong.csv", "text/csv", csv.getBytes(StandardCharsets.UTF_8));

        assertThrows(IllegalArgumentException.class, () ->
                csvImportService.importStudents(file, 1L, "0911000003"));
    }

    @Test
    void testNonCsvFileExtensionThrowsException() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "students.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "dummy content".getBytes(StandardCharsets.UTF_8));

        assertThrows(IllegalArgumentException.class, () ->
                csvImportService.importStudents(file, 1L, "0911000003"));
    }
}
