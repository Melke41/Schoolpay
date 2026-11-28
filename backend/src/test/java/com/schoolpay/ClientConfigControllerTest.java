package com.schoolpay;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.schoolpay.controller.ReferenceController;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ClientConfigControllerTest extends AbstractPostgresIT {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    @DisplayName("GET /api/reference/client-config is public and returns HTTP 200 with default rail flags")
    void testGetClientConfigDefaultPublicEndpoint() throws Exception {
        String url = "http://localhost:" + port + "/api/reference/client-config";
        ResponseEntity<String> response = restTemplate.getForEntity(url, String.class);

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNotNull(response.getBody());

        JsonNode root = objectMapper.readTree(response.getBody());
        assertTrue(root.path("success").asBoolean());
        assertEquals("Client configuration retrieved successfully", root.path("message").asText());

        JsonNode data = root.path("data");
        assertTrue(data.path("telebirrEnabled").asBoolean());
        assertTrue(data.path("cbeEnabled").asBoolean());
        assertTrue(data.path("bankTransferEnabled").asBoolean());
        assertEquals("", data.path("maintenanceBanner").asText());
    }

    @Test
    @DisplayName("GET /api/reference/client-config returns accurate disabled rail flags and maintenance banner")
    void testGetClientConfigReflectsConfiguredFlagsAndBanner() throws Exception {
        ReferenceController controller = new ReferenceController(
                false,
                true,
                false,
                "Telebirr is undergoing scheduled maintenance"
        );
        MockMvc mockMvc = MockMvcBuilders.standaloneSetup(controller).build();

        mockMvc.perform(get("/api/reference/client-config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.telebirrEnabled").value(false))
                .andExpect(jsonPath("$.data.cbeEnabled").value(true))
                .andExpect(jsonPath("$.data.bankTransferEnabled").value(false))
                .andExpect(jsonPath("$.data.maintenanceBanner").value("Telebirr is undergoing scheduled maintenance"));
    }

    @Test
    @DisplayName("application.properties defines live rail toggle and maintenance banner properties")
    void testApplicationPropertiesDefineClientConfigKeys() throws Exception {
        Path mainPropsPath = Path.of("src/main/resources/application.properties");
        assertTrue(Files.exists(mainPropsPath), "src/main/resources/application.properties should exist");

        Properties props = new Properties();
        try (var reader = Files.newBufferedReader(mainPropsPath, StandardCharsets.UTF_8)) {
            props.load(reader);
        }

        assertEquals("${TELEBIRR_ENABLED:true}", props.getProperty("app.rails.telebirr-enabled"));
        assertEquals("${CBE_ENABLED:true}", props.getProperty("app.rails.cbe-enabled"));
        assertEquals("${BANK_TRANSFER_ENABLED:true}", props.getProperty("app.rails.bank-transfer-enabled"));
        assertEquals("${MAINTENANCE_BANNER:}", props.getProperty("app.maintenance-banner"));
    }
}
