package com.schoolpay.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@ConfigurationProperties(prefix = "supabase")
@Getter
@Setter
public class SupabaseConfig {

    private String url;
    private String anonKey;
    private String serviceKey;
    private StorageConfig storage = new StorageConfig();

    @Getter
    @Setter
    public static class StorageConfig {
        private String bucket = "school-logos";
        private String publicUrl;
    }
}
