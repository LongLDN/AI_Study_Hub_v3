package com.aistudyhub.service;

import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Request;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedGetObjectRequest;

import java.net.URI;
import org.springframework.beans.factory.annotation.Autowired;
import java.time.Duration;

@Service
public class CloudflareR2StorageService {
    public record StorageUsage(long usedBytes, long objectCount) {}

    @Value("${cloudflare.r2.account-id:}")
    private String accountId;

    @Value("${cloudflare.r2.access-key-id:}")
    private String accessKeyId;

    @Value("${cloudflare.r2.secret-access-key:}")
    private String secretAccessKey;

    @Value("${cloudflare.r2.bucket:}")
    private String bucketName;

    @Autowired(required = false)
    private SystemConfigService systemConfigService;

    private record Clients(String account, AwsBasicCredentials credentials, S3Client client, S3Presigner signer) {}
    private Clients active;

    private String getEffectiveAccountId() {
        String val = systemConfigService != null ? systemConfigService.getValue("cloudflare.r2_account_id") : "";
        return val != null && !val.isBlank() ? val.trim() : (accountId != null ? accountId.trim() : "");
    }

    private String getEffectiveAccessKeyId() {
        String val = systemConfigService != null ? systemConfigService.getValue("cloudflare.r2_access_key_id") : "";
        return val != null && !val.isBlank() ? val.trim() : (accessKeyId != null ? accessKeyId.trim() : "");
    }

    private String getEffectiveSecretAccessKey() {
        String val = systemConfigService != null ? systemConfigService.getValue("cloudflare.r2_secret_access_key") : "";
        return val != null && !val.isBlank() ? val.trim() : (secretAccessKey != null ? secretAccessKey.trim() : "");
    }

    private String getEffectiveBucketName() {
        String val = systemConfigService != null ? systemConfigService.getValue("cloudflare.r2_bucket") : "";
        return val != null && !val.isBlank() ? val.trim() : (bucketName != null ? bucketName.trim() : "");
    }

    private synchronized Clients clients() {
        String account = getEffectiveAccountId();
        if (!account.matches("[a-zA-Z0-9-]+")) throw new IllegalStateException("Invalid R2 account ID.");
        var credentials = AwsBasicCredentials.create(getEffectiveAccessKeyId(), getEffectiveSecretAccessKey());
        if (active == null || !active.account().equals(account) || !active.credentials().equals(credentials)) {
            var endpoint = URI.create("https://" + account + ".r2.cloudflarestorage.com");
            var provider = StaticCredentialsProvider.create(credentials);
            var region = Region.of("auto");
            var client = S3Client.builder().endpointOverride(endpoint).credentialsProvider(provider).region(region).build();
            var signer = S3Presigner.builder().endpointOverride(endpoint).credentialsProvider(provider).region(region).build();
            closeClients();
            active = new Clients(account, credentials, client, signer);
        }
        return active;
    }

    @PreDestroy
    synchronized void closeClients() {
        if (active != null) {
            active.client().close();
            active.signer().close();
            active = null;
        }
    }

    public boolean isConfigured() {
        String accId = getEffectiveAccountId();
        String accessKey = getEffectiveAccessKeyId();
        String secretKey = getEffectiveSecretAccessKey();
        String bucket = getEffectiveBucketName();
        return !accId.isBlank() && !accessKey.isBlank() && !secretKey.isBlank() && !bucket.isBlank();
    }

    public void checkBucket(String account, String accessKey, String secret, String bucket) {
        if (!account.matches("[A-Za-z0-9-]+") || bucket.isBlank()) throw new IllegalArgumentException("Invalid R2 bucket.");
        var endpoint = URI.create("https://" + account + ".r2.cloudflarestorage.com");
        var credentials = StaticCredentialsProvider.create(AwsBasicCredentials.create(accessKey, secret));
        try (var probe = S3Client.builder().endpointOverride(endpoint).credentialsProvider(credentials)
                .region(Region.of("auto")).overrideConfiguration(c -> c.apiCallTimeout(Duration.ofSeconds(12))).build()) {
            probe.headBucket(request -> request.bucket(bucket));
        }
    }

    public void upload(String key, String contentType, byte[] bytes) {
        if (!isConfigured()) {
            throw new IllegalStateException("Cloudflare R2 is not properly configured.");
        }
        PutObjectRequest putRequest = PutObjectRequest.builder()
                .bucket(getEffectiveBucketName())
                .key(key)
                .contentType(contentType)
                .build();
        clients().client().putObject(putRequest, RequestBody.fromBytes(bytes));
    }

    public byte[] download(String key) {
        if (!isConfigured()) {
            throw new IllegalStateException("Cloudflare R2 is not properly configured.");
        }
        GetObjectRequest getRequest = GetObjectRequest.builder()
                .bucket(getEffectiveBucketName())
                .key(key)
                .build();
        return clients().client().getObjectAsBytes(getRequest).asByteArray();
    }

    public void delete(String key) {
        if (!isConfigured()) {
            throw new IllegalStateException("Cloudflare R2 is not properly configured.");
        }
        DeleteObjectRequest deleteRequest = DeleteObjectRequest.builder()
                .bucket(getEffectiveBucketName())
                .key(key)
                .build();
        clients().client().deleteObject(deleteRequest);
    }

    public StorageUsage getUsage() {
        if (!isConfigured()) {
            throw new IllegalStateException("Cloudflare R2 is not properly configured.");
        }
        long usedBytes = 0L;
        long objectCount = 0L;
        ListObjectsV2Request request = ListObjectsV2Request.builder().bucket(getEffectiveBucketName()).build();
        for (var page : clients().client().listObjectsV2Paginator(request)) {
            for (var object : page.contents()) {
                usedBytes += object.size() == null ? 0L : object.size();
                objectCount++;
            }
        }
        return new StorageUsage(usedBytes, objectCount);
    }

    /**
     * Luôn trả URL đã ký, hết hạn sau 1 giờ.
     *
     * Trước đây nếu cấu hình cloudflare.r2.public-url thì hàm này trả URL public vĩnh viễn —
     * ai có link là tải được, bỏ qua toàn bộ kiểm tra quyền ở DocumentService, tức là document
     * PRIVATE cũng bị lộ. Bucket R2 phải để private và chỉ truy cập qua presigned URL.
     */
    public String getDownloadUrl(String key) {
        if (!isConfigured()) {
            throw new IllegalStateException("Cloudflare R2 is not properly configured.");
        }

        GetObjectRequest getRequest = GetObjectRequest.builder()
                .bucket(getEffectiveBucketName())
                .key(key)
                .build();

        GetObjectPresignRequest presignRequest = GetObjectPresignRequest.builder()
                .signatureDuration(Duration.ofHours(1))
                .getObjectRequest(getRequest)
                .build();

        PresignedGetObjectRequest presigned = clients().signer().presignGetObject(presignRequest);
        return presigned.url().toString();
    }
}
