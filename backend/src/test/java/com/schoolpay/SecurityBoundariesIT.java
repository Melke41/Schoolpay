package com.schoolpay;

import com.schoolpay.util.JwtUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@AutoConfigureMockMvc
public class SecurityBoundariesIT extends AbstractPostgresIT {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtUtil jwtUtil;

    private String parentToken;
    private String schoolAdminToken;
    private String superAdminToken;

    private static RequestPostProcessor isolatedIp() {
        return request -> {
            request.setRemoteAddr("10.88.0.50");
            return request;
        };
    }

    @BeforeEach
    void setUpTokens() {
        parentToken = sessionToken("0911990001", 0L, "PARENT", 9001L);
        schoolAdminToken = sessionToken("0911990002", 9001L, "SCHOOL_ADMIN", 9002L);
        superAdminToken = sessionToken("0911990003", 0L, "SUPER_ADMIN", 9003L);
    }

    @Test
    @DisplayName("Unauthenticated requests to protected and unmapped routes return 401 JSON")
    void unauthenticatedRequests_return401Json() throws Exception {
        String[] protectedGetRoutes = {
                "/api/admin/students",
                "/api/parent/dashboard",
                "/api/superadmin/audit-logs",
                "/api/profile",
                "/api/health/detailed",
                "/actuator/info",
                "/api/nonexistent-unmapped-endpoint"
        };

        for (String route : protectedGetRoutes) {
            mockMvc.perform(get(route).with(isolatedIp()))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.error").value("Unauthorized"));
        }

        mockMvc.perform(post("/api/payments/initiate")
                        .with(isolatedIp())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error").value("Unauthorized"));

        mockMvc.perform(post("/api/auth/logout").with(isolatedIp()))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error").value("Unauthorized"));
    }

    @Test
    @DisplayName("Invalid/malformed Bearer token returns 401 Unauthorized")
    void malformedJwtToken_returns401() throws Exception {
        mockMvc.perform(get("/api/admin/students")
                        .with(isolatedIp())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer invalid.jwt.token"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error").value("Unauthorized"));
    }

    @Test
    @DisplayName("PARENT role is forbidden (403) from admin, superadmin, detailed health, and actuator routes")
    void parentRole_forbiddenFromAdminAndSuperAdminRoutes() throws Exception {
        String[] forbiddenRoutes = {
                "/api/admin/students",
                "/api/admin/audit-logs",
                "/api/superadmin/audit-logs",
                "/api/health/detailed",
                "/actuator/info"
        };

        for (String route : forbiddenRoutes) {
            mockMvc.perform(get(route)
                            .with(isolatedIp())
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + parentToken))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.error").value("Forbidden"));
        }
    }

    @Test
    @DisplayName("SCHOOL_ADMIN role is forbidden (403) from superadmin, parent, payment initiation, and detailed health routes")
    void schoolAdminRole_forbiddenFromSuperAdminAndParentRoutes() throws Exception {
        String[] forbiddenGetRoutes = {
                "/api/superadmin/audit-logs",
                "/api/parent/dashboard",
                "/api/health/detailed",
                "/actuator/info"
        };

        for (String route : forbiddenGetRoutes) {
            mockMvc.perform(get(route)
                            .with(isolatedIp())
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + schoolAdminToken))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.error").value("Forbidden"));
        }

        mockMvc.perform(post("/api/payments/initiate")
                        .with(isolatedIp())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + schoolAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("Forbidden"));
    }

    @Test
    @DisplayName("SUPER_ADMIN role can access superadmin audit logs and detailed health")
    void superAdminRole_allowedOnPlatformRoutes() throws Exception {
        mockMvc.perform(get("/api/superadmin/audit-logs")
                        .with(isolatedIp())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + superAdminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        mockMvc.perform(get("/api/health/detailed")
                        .with(isolatedIp())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + superAdminToken))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("Public health/reference endpoints are accessible without auth and emit security headers")
    void publicRoutesAndSecurityHeaders_enforced() throws Exception {
        mockMvc.perform(get("/api/health").with(isolatedIp()))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("Content-Security-Policy", containsString("frame-ancestors 'none'")))
                .andExpect(header().string("Referrer-Policy", "strict-origin-when-cross-origin"));

        for (String probe : new String[]{"readiness", "liveness"}) {
            mockMvc.perform(get("/actuator/health/" + probe).with(isolatedIp()))
                    .andExpect(status().isOk());
        }
        mockMvc.perform(get("/actuator/health").with(isolatedIp()))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/reference/regions").with(isolatedIp()))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("CORS preflight rejects untrusted origins and allows trusted schoolpay.et origin")
    void corsPreflight_rejectsUntrustedOrigin_allowsTrustedOrigin() throws Exception {
        mockMvc.perform(options("/api/health")
                        .with(isolatedIp())
                        .header(HttpHeaders.ORIGIN, "https://evil.example.com")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN));

        mockMvc.perform(options("/api/health")
                        .with(isolatedIp())
                        .header(HttpHeaders.ORIGIN, "https://schoolpay.et")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "https://schoolpay.et"))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS, "true"));
    }
}
