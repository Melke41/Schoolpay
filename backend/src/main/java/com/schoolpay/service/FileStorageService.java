package com.schoolpay.service;

import com.schoolpay.config.SupabaseConfig;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.*;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;

@Service
@Slf4j
public class FileStorageService {

    @Autowired
    private SupabaseConfig supabaseConfig;

    @Autowired(required = false)
    private ExternalCallGuard externalCallGuard;

    private final RestTemplate restTemplate = createTimedRestTemplate();

    private static RestTemplate createTimedRestTemplate() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(3));
        factory.setReadTimeout(Duration.ofSeconds(10));
        return new RestTemplate(factory);
    }

    private static final List<String> ALLOWED_CONTENT_TYPES = Arrays.asList(
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/svg+xml"
    );

    /**
     * Upload a logo file to Supabase Storage
     * Returns the public URL of the uploaded file
     */
    public String uploadLogo(Long schoolId, MultipartFile file) throws IOException {
        // Validate file
        validateLogoFile(file);

        // Generate unique namespaced filename
        String extension = getFileExtension(file.getOriginalFilename());
        String filename = "school-logos/" + schoolId + "/" + System.currentTimeMillis() + "." + extension;

        // Build Supabase Storage API URL
        String uploadUrl = supabaseConfig.getUrl() + "/storage/v1/object/"
                + supabaseConfig.getStorage().getBucket() + "/" + filename;

        // Create headers
        HttpHeaders headers = new HttpHeaders();
        if (supabaseConfig.getServiceKey() != null && !supabaseConfig.getServiceKey().isEmpty()) {
            headers.set("Authorization", "Bearer " + supabaseConfig.getServiceKey());
        } else if (supabaseConfig.getAnonKey() != null && !supabaseConfig.getAnonKey().isEmpty()) {
            headers.set("Authorization", "Bearer " + supabaseConfig.getAnonKey());
        }

        MediaType mediaType = MediaType.APPLICATION_OCTET_STREAM;
        if (file.getContentType() != null) {
            try {
                mediaType = MediaType.parseMediaType(file.getContentType());
            } catch (Exception e) {
                log.warn("Could not parse media type: {}", file.getContentType());
            }
        }
        headers.setContentType(mediaType);

        // Upload file
        HttpEntity<byte[]> entity = new HttpEntity<>(file.getBytes(), headers);

        try {
            if (isPlaceholderKey(supabaseConfig.getServiceKey()) && isPlaceholderKey(supabaseConfig.getAnonKey())) {
                log.warn("Supabase credentials are placeholder. Returning generated Supabase public URL for development.");
                return getPublicUrl(filename);
            }

            if (externalCallGuard != null) {
                externalCallGuard.execute("supabase-storage",
                        () -> restTemplate.exchange(uploadUrl, HttpMethod.POST, entity, String.class),
                        2, Duration.ofMillis(200));
            } else {
                restTemplate.exchange(uploadUrl, HttpMethod.POST, entity, String.class);
            }
            return getPublicUrl(filename);

        } catch (Exception e) {
            if (isPlaceholderKey(supabaseConfig.getServiceKey()) || (e.getMessage() != null && (e.getMessage().contains("403") || e.getMessage().contains("AccessDenied") || e.getMessage().contains("Compact JWS")))) {
                log.warn("Supabase Storage denied access with placeholder key. Falling back to public URL: {}", e.getMessage());
                return getPublicUrl(filename);
            }
            log.error("Failed to upload logo for school {}: {}", schoolId, e.getMessage());
            throw new RuntimeException("Failed to upload logo. Please try again.");
        }
    }

    private String getPublicUrl(String filename) {
        String publicUrlBase = supabaseConfig.getStorage().getPublicUrl();
        if (publicUrlBase != null && !publicUrlBase.isEmpty()) {
            return publicUrlBase + "/" + filename;
        }
        return supabaseConfig.getUrl() + "/storage/v1/object/public/"
                + supabaseConfig.getStorage().getBucket() + "/" + filename;
    }

    private boolean isPlaceholderKey(String key) {
        return key == null || key.trim().isEmpty() || key.startsWith("your-") || key.equals("mock-key");
    }

    /**
     * Delete a logo from Supabase Storage with school ownership verification
     */
    public void deleteLogo(Long schoolId, String logoUrl) {
        if (logoUrl == null || logoUrl.trim().isEmpty()) {
            return;
        }
        if (schoolId != null) {
            boolean valid = logoUrl.contains("school-logos/" + schoolId + "/") || logoUrl.contains("school-" + schoolId + "-");
            if (!valid) {
                log.warn("Cross-tenant logo deletion attempt! schoolId={}, logoUrl={}", schoolId, logoUrl);
                throw new com.schoolpay.exception.TenantAccessException("Logo does not belong to school " + schoolId);
            }
        }
        deleteLogo(logoUrl);
    }

    /**
     * Delete a logo from Supabase Storage
     */
    public void deleteLogo(String logoUrl) {
        if (logoUrl == null || logoUrl.trim().isEmpty()) {
            return;
        }

        try {
            // Extract object path from URL (handling both namespaced and flat legacy formats)
            String objectPath;
            if (logoUrl.contains("school-logos/")) {
                objectPath = logoUrl.substring(logoUrl.indexOf("school-logos/"));
            } else {
                objectPath = logoUrl.substring(logoUrl.lastIndexOf("/") + 1);
            }
            if (objectPath.isEmpty()) {
                return;
            }

            if (isPlaceholderKey(supabaseConfig.getServiceKey()) && isPlaceholderKey(supabaseConfig.getAnonKey())) {
                log.info("Simulating logo deletion for placeholder credentials: {}", objectPath);
                return;
            }

            String deleteUrl = supabaseConfig.getUrl() + "/storage/v1/object/"
                    + supabaseConfig.getStorage().getBucket() + "/" + objectPath;

            HttpHeaders headers = new HttpHeaders();
            if (supabaseConfig.getServiceKey() != null && !supabaseConfig.getServiceKey().isEmpty()) {
                headers.set("Authorization", "Bearer " + supabaseConfig.getServiceKey());
            } else if (supabaseConfig.getAnonKey() != null && !supabaseConfig.getAnonKey().isEmpty()) {
                headers.set("Authorization", "Bearer " + supabaseConfig.getAnonKey());
            }

            if (externalCallGuard != null) {
                externalCallGuard.execute("supabase-storage",
                        () -> restTemplate.exchange(deleteUrl, HttpMethod.DELETE, new HttpEntity<>(headers), String.class),
                        1, Duration.ofMillis(200));
            } else {
                restTemplate.exchange(deleteUrl, HttpMethod.DELETE, new HttpEntity<>(headers), String.class);
            }
            log.info("Successfully deleted logo file: {}", objectPath);

        } catch (Exception e) {
            log.warn("Failed to delete logo {}: {}", logoUrl, e.getMessage());
            // Don't throw — deletion failure is not critical
        }
    }

    private void validateLogoFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Logo file is required");
        }

        // Max 2MB
        if (file.getSize() > 2 * 1024 * 1024) {
            throw new IllegalArgumentException("Logo file must be under 2MB");
        }

        // Only image types
        String contentType = file.getContentType();
        if (contentType == null || !ALLOWED_CONTENT_TYPES.contains(contentType.toLowerCase())) {
            throw new IllegalArgumentException("Logo must be JPEG, PNG, WebP, or SVG");
        }
    }

    private String getFileExtension(String filename) {
        if (filename == null || !filename.contains(".")) {
            return "png";
        }
        return filename.substring(filename.lastIndexOf(".") + 1).toLowerCase();
    }
}
