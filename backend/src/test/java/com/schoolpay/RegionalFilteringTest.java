package com.schoolpay;

import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.RegionalSummary;
import com.schoolpay.dto.SchoolResponse;
import com.schoolpay.model.School;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.service.SchoolService;
import com.schoolpay.util.EthiopiaRegions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.MockitoAnnotations;

import java.util.Arrays;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.*;

class RegionalFilteringTest {

    @Mock
    private SchoolRepository schoolRepository;

    @Mock
    private StudentRepository studentRepository;

    @InjectMocks
    private SchoolService schoolService;

    @BeforeEach
    void setUp() {
        MockitoAnnotations.openMocks(this);
    }

    @Test
    void testEthiopiaRegionsData() {
        List<String> regions = EthiopiaRegions.getAllRegions();
        assertNotNull(regions);
        assertEquals(13, regions.size());
        assertTrue(regions.contains("Addis Ababa"));
        assertTrue(regions.contains("Oromia"));
        assertTrue(regions.contains("Amhara"));
        assertTrue(regions.contains("SNNPR"));
        assertTrue(regions.contains("Tigray"));
        assertTrue(regions.contains("Sidama"));

        // Cities for Oromia
        List<String> oromiaCities = EthiopiaRegions.getCitiesForRegion("Oromia");
        assertNotNull(oromiaCities);
        assertTrue(oromiaCities.contains("Adama"));
        assertTrue(oromiaCities.contains("Jimma"));
        assertTrue(oromiaCities.contains("Bishoftu"));

        // Validation
        assertTrue(EthiopiaRegions.isValidRegion("SNNPR"));
        assertTrue(EthiopiaRegions.isValidRegion("Addis Ababa"));
        assertFalse(EthiopiaRegions.isValidRegion("Unknown Region"));
        assertFalse(EthiopiaRegions.isValidRegion(null));
    }

    @Test
    void testGetSchoolsByRegion() {
        School s1 = School.builder().id(1L).name("Hawassa Academy").region("SNNPR").city("Hawassa").subscriptionStatus("ACTIVE").build();
        School s2 = School.builder().id(2L).name("Alaba Model School").region("SNNPR").city("Alaba").subscriptionStatus("TRIAL").build();

        when(schoolRepository.findByRegionOrderByNameAsc("SNNPR")).thenReturn(Arrays.asList(s2, s1));

        List<SchoolResponse> responses = schoolService.getSchoolsByRegion("SNNPR");
        assertEquals(2, responses.size());
        assertEquals("Alaba Model School", responses.get(0).getName());
        assertEquals("SNNPR", responses.get(0).getRegion());
        assertEquals("Alaba", responses.get(0).getCity());
    }

    @Test
    void testGetSchoolsByCity() {
        School s = School.builder().id(1L).name("Jimma Community School").region("Oromia").city("Jimma").subscriptionStatus("ACTIVE").build();

        when(schoolRepository.findByCityOrderByNameAsc("Jimma")).thenReturn(List.of(s));

        List<SchoolResponse> responses = schoolService.getSchoolsByCity("Jimma");
        assertEquals(1, responses.size());
        assertEquals("Jimma", responses.get(0).getCity());
        assertEquals("Oromia", responses.get(0).getRegion());
    }

    @Test
    void testSearchSchoolsByName() {
        School s = School.builder().id(1L).name("Rift Valley International School").region("Oromia").city("Adama").subscriptionStatus("ACTIVE").build();

        when(schoolRepository.findByNameContainingIgnoreCase("Rift")).thenReturn(List.of(s));

        List<SchoolResponse> responses = schoolService.searchSchoolsByName("Rift");
        assertEquals(1, responses.size());
        assertEquals("Rift Valley International School", responses.get(0).getName());
    }

    @Test
    void testGetRegionalSummaries() {
        School s1 = School.builder().id(1L).name("School A").region("Oromia").city("Adama").subscriptionStatus("ACTIVE").build();
        School s2 = School.builder().id(2L).name("School B").region("Oromia").city("Jimma").subscriptionStatus("TRIAL").build();
        School s3 = School.builder().id(3L).name("School C").region("Amhara").city("Gondar").subscriptionStatus("INACTIVE").build();

        when(schoolRepository.findAll()).thenReturn(Arrays.asList(s1, s2, s3));
        when(studentRepository.countBySchoolIdAndIsActiveTrue(anyLong())).thenReturn(25L);

        List<RegionalSummary> summaries = schoolService.getRegionalSummaries();
        assertNotNull(summaries);
        assertEquals(2, summaries.size()); // Oromia (2 schools), Amhara (1 school)

        // Sorted by totalSchools descending -> Oromia first
        RegionalSummary top = summaries.get(0);
        assertEquals("Oromia", top.getRegion());
        assertEquals(2L, top.getTotalSchools());
        assertEquals(1L, top.getActiveSchools());
        assertEquals(1L, top.getTrialSchools());
        assertEquals(0L, top.getInactiveSchools());
        assertEquals(50L, top.getTotalStudents()); // 25 * 2
        assertEquals(2, top.getCities().size());

        RegionalSummary second = summaries.get(1);
        assertEquals("Amhara", second.getRegion());
        assertEquals(1L, second.getTotalSchools());
        assertEquals(0L, second.getActiveSchools());
        assertEquals(1L, second.getInactiveSchools());
    }
}
