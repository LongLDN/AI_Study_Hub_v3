package com.aistudyhub.service;

import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.reactive.function.client.WebClient;

import java.util.ArrayDeque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.time.Duration;
import java.time.Instant;

import org.springframework.beans.factory.annotation.Autowired;

@Service
@RequiredArgsConstructor
public class StorageSettingsService {
    private static final long SUPABASE_INCLUDED_BYTES = 1_000_000_000L;
    private static final long R2_INCLUDED_BYTES = 10_000_000_000L;
    private static final int LIST_PAGE_SIZE = 100;
    private static final Duration USAGE_CACHE_TTL = Duration.ofMinutes(2);

    private final JdbcTemplate jdbc;
    private final CloudflareR2StorageService cloudflareR2StorageService;
    private final WebClient supabaseWebClient;

    @Autowired(required = false)
    private SystemConfigService systemConfigService;

    private final Object usageCacheLock = new Object();
    private volatile Map<String, Object> cachedUsage;
    private volatile Instant cachedUsageAt;

    @Value("${supabase.url:}")
    private String supabaseUrl;

    @Value("${supabase.key:}")
    private String supabaseKey;

    @Value("${supabase.bucket:}")
    private String supabaseBucket;

    @Value("${storage.provider:SUPABASE}")
    private String defaultProvider;

    private String getEffectiveSupabaseUrl() {
        String val = systemConfigService != null ? systemConfigService.getValue("supabase.url") : "";
        return notBlank(val) ? val.trim() : (supabaseUrl != null ? supabaseUrl.trim() : "");
    }

    private String getEffectiveSupabaseKey() {
        String val = systemConfigService != null ? systemConfigService.getValue("supabase.service_key") : "";
        if (!getEffectiveSupabaseUrl().replaceFirst("/+$", "").equals(
                supabaseUrl == null ? "" : supabaseUrl.trim().replaceFirst("/+$", ""))) return val == null ? "" : val.trim();
        if (!notBlank(val)) val = systemConfigService != null ? systemConfigService.getValue("supabase.anon_key") : "";
        return notBlank(val) ? val.trim() : (supabaseKey != null ? supabaseKey.trim() : "");
    }

    String getEffectiveSupabaseBucket() {
        String val = systemConfigService != null ? systemConfigService.getValue("supabase.bucket") : "";
        return notBlank(val) ? val.trim() : (supabaseBucket != null ? supabaseBucket.trim() : "documents");
    }

    public boolean isSupabaseConfigured() {
        return notBlank(getEffectiveSupabaseUrl()) && notBlank(getEffectiveSupabaseKey()) && notBlank(getEffectiveSupabaseBucket());
    }

    public boolean isR2Configured() {
        return cloudflareR2StorageService.isConfigured();
    }

    @PostConstruct
    public void ensureSchema() {
        jdbc.update("""
            INSERT INTO STORAGE_SETTINGS (setting_id, provider) VALUES (1, ?) ON CONFLICT (setting_id) DO NOTHING
            """, normalize(defaultProvider));
    }

    public String provider() {
        try {
            String value = jdbc.queryForObject("SELECT provider FROM STORAGE_SETTINGS WHERE setting_id = 1", String.class);
            return normalize(value);
        } catch (Exception ignored) {
            return normalize(defaultProvider);
        }
    }

    public String providerForUpload(String originalName) {
        return originalName.toLowerCase(Locale.ROOT).endsWith(".pdf") ? provider() : convertedProvider();
    }

    private String convertedProvider() {
        return normalize(jdbc.queryForObject(
                "SELECT COALESCE(converted_provider, provider) FROM STORAGE_SETTINGS WHERE setting_id = 1",
                String.class));
    }

    WebClient supabaseClient() {
        String key = getEffectiveSupabaseKey();
        return supabaseWebClient.mutate().baseUrl(supabaseBaseUrl())
                .defaultHeader("apikey", key).defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + key).build();
    }

    String supabaseBaseUrl() {
        return getEffectiveSupabaseUrl().replaceFirst("/+$", "");
    }

    public Map<String, Object> publicSettings() {
        String provider = provider();
        boolean supabaseConfigured = isSupabaseConfigured();
        boolean r2Configured = isR2Configured();
        return Map.of(
            "provider", provider.toLowerCase(Locale.ROOT),
            "convertedProvider", convertedProvider().toLowerCase(Locale.ROOT),
            "supabaseConfigured", supabaseConfigured,
            "r2Configured", r2Configured
        );
    }

    public Map<String, Object> usage() {
        Map<String, Object> current = cachedUsage;
        Instant updatedAt = cachedUsageAt;
        if (current != null && updatedAt != null && updatedAt.plus(USAGE_CACHE_TTL).isAfter(Instant.now())) {
            return current;
        }
        synchronized (usageCacheLock) {
            current = cachedUsage;
            updatedAt = cachedUsageAt;
            if (current != null && updatedAt != null && updatedAt.plus(USAGE_CACHE_TTL).isAfter(Instant.now())) {
                return current;
            }
            current = calculateUsage();
            cachedUsage = current;
            cachedUsageAt = Instant.now();
            return current;
        }
    }

    private Map<String, Object> calculateUsage() {
        Map<String, Object> supabase = supabaseUsage();
        Map<String, Object> r2 = r2Usage();

        long actualBytes = longValue(supabase.get("usedBytes")) + longValue(r2.get("usedBytes"));
        long actualObjects = longValue(supabase.get("objectCount")) + longValue(r2.get("objectCount"));
        long includedBytes = SUPABASE_INCLUDED_BYTES + R2_INCLUDED_BYTES;

        Map<String, Object> tracked = jdbc.queryForObject("""
                SELECT COALESCE(SUM(COALESCE(document_size, 0)), 0) AS \"usedBytes\",
                       COUNT(*) AS \"objectCount\"
                FROM DOCUMENT
                WHERE document_url IS NOT NULL
                """, (rs, rowNum) -> Map.of(
                "usedBytes", rs.getLong("usedBytes"),
                "objectCount", rs.getLong("objectCount")
        ));

        Map<String, Object> total = new LinkedHashMap<>();
        total.put("usedBytes", actualBytes);
        total.put("includedBytes", includedBytes);
        total.put("objectCount", actualObjects);
        total.put("percent", includedBytes == 0 ? 0D : Math.min(100D, actualBytes * 100D / includedBytes));

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("activeProvider", provider().toLowerCase(Locale.ROOT));
        result.put("convertedProvider", convertedProvider().toLowerCase(Locale.ROOT));
        result.put("total", total);
        result.put("supabase", supabase);
        result.put("r2", r2);
        result.put("database", tracked == null ? Map.of("usedBytes", 0L, "objectCount", 0L) : tracked);
        result.put("checkedAt", java.time.OffsetDateTime.now().toString());
        return result;
    }

    @Transactional
    public Map<String, Object> save(String value, String converted, Integer updatedBy) {
        String provider = normalize(value);
        String convertedProvider = converted == null ? provider : normalize(converted);
        requireConfigured(provider);
        requireConfigured(convertedProvider);
        jdbc.update("""
            UPDATE STORAGE_SETTINGS SET provider = ?, converted_provider = ?,
                updated_at = LOCALTIMESTAMP, updated_by = ? WHERE setting_id = 1
            """, provider, convertedProvider, updatedBy);
        cachedUsage = null;
        cachedUsageAt = null;
        return publicSettings();
    }

    private void requireConfigured(String provider) {
        if ("R2".equals(provider) && !isR2Configured()) {
            throw new IllegalArgumentException("Cloudflare R2 is not fully configured. Please set R2 credentials in Cloudflare settings first.");
        }
        if ("SUPABASE".equals(provider) && !isSupabaseConfigured()) {
            throw new IllegalArgumentException("Supabase Storage is not fully configured. Please set Supabase credentials in Supabase settings first.");
        }
    }

    private String normalize(String value) {
        String provider = value == null ? "SUPABASE" : value.trim().toUpperCase(Locale.ROOT);
        if (!provider.equals("SUPABASE") && !provider.equals("R2")) throw new IllegalArgumentException("Storage provider must be Supabase or Cloudflare R2.");
        return provider;
    }

    private Map<String, Object> supabaseUsage() {
        boolean configured = isSupabaseConfigured();
        if (!configured) return providerUsage(false, false, 0L, 0L, SUPABASE_INCLUDED_BYTES, "Not configured");

        try {
            long bytes = 0L;
            long objects = 0L;
            ArrayDeque<String> prefixes = new ArrayDeque<>();
            prefixes.add("");
            while (!prefixes.isEmpty()) {
                String prefix = prefixes.removeFirst();
                for (int offset = 0; ; offset += LIST_PAGE_SIZE) {
                    List<Map<String, Object>> items = supabaseClient().post()
                            .uri("/storage/v1/object/list/" + getEffectiveSupabaseBucket())
                            .contentType(MediaType.APPLICATION_JSON)
                            .bodyValue(Map.of(
                                    "prefix", prefix,
                                    "limit", LIST_PAGE_SIZE,
                                    "offset", offset,
                                    "sortBy", Map.of("column", "name", "order", "asc")
                            ))
                            .retrieve()
                            .bodyToMono(new ParameterizedTypeReference<List<Map<String, Object>>>() {})
                            .block();
                    if (items == null || items.isEmpty()) break;
                    for (Map<String, Object> item : items) {
                        Object metadataValue = item.get("metadata");
                        if (metadataValue instanceof Map<?, ?> metadata) {
                            bytes += longValue(metadata.get("size"));
                            objects++;
                        } else {
                            String name = String.valueOf(item.getOrDefault("name", "")).trim();
                            if (!name.isEmpty()) prefixes.add(prefix.isEmpty() ? name : prefix + "/" + name);
                        }
                    }
                    if (items.size() < LIST_PAGE_SIZE) break;
                }
            }
            return providerUsage(true, true, bytes, objects, SUPABASE_INCLUDED_BYTES, null);
        } catch (Exception exception) {
            return providerUsage(true, false, 0L, 0L, SUPABASE_INCLUDED_BYTES, rootMessage(exception));
        }
    }

    private Map<String, Object> r2Usage() {
        if (!cloudflareR2StorageService.isConfigured()) {
            return providerUsage(false, false, 0L, 0L, R2_INCLUDED_BYTES, "Not configured");
        }
        try {
            CloudflareR2StorageService.StorageUsage usage = cloudflareR2StorageService.getUsage();
            return providerUsage(true, true, usage.usedBytes(), usage.objectCount(), R2_INCLUDED_BYTES, null);
        } catch (Exception exception) {
            return providerUsage(true, false, 0L, 0L, R2_INCLUDED_BYTES, rootMessage(exception));
        }
    }

    private Map<String, Object> providerUsage(boolean configured, boolean reachable, long usedBytes,
                                              long objectCount, long includedBytes, String error) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("configured", configured);
        result.put("reachable", reachable);
        result.put("usedBytes", usedBytes);
        result.put("objectCount", objectCount);
        result.put("includedBytes", includedBytes);
        result.put("percent", includedBytes == 0 ? 0D : Math.min(100D, usedBytes * 100D / includedBytes));
        if (error != null && !error.isBlank()) result.put("error", error);
        return result;
    }

    private boolean notBlank(String value) {
        return value != null && !value.isBlank();
    }

    private long longValue(Object value) {
        return value instanceof Number number ? number.longValue() : 0L;
    }

    private String rootMessage(Exception exception) {
        Throwable cause = exception;
        while (cause.getCause() != null) cause = cause.getCause();
        String message = cause.getMessage();
        return message == null || message.isBlank() ? "Connection failed" : message;
    }
}
