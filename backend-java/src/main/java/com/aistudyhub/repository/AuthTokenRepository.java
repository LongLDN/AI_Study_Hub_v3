package com.aistudyhub.repository;
import com.aistudyhub.entity.AuthToken;
import com.aistudyhub.entity.TokenType;
import com.aistudyhub.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;
import java.util.Optional;
@Repository
public interface AuthTokenRepository extends JpaRepository<AuthToken, Integer> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    Optional<AuthToken> findByToken(String token);
    
    // Tìm token theo prefix "SHORTCODE-" (dùng khi user nhập mã 6 số từ email)
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    Optional<AuthToken> findFirstByTokenStartingWithAndTokenTypeAndExpiresAtAfter(String prefix, TokenType tokenType, java.time.LocalDateTime now);
    
    @Modifying
    @Query("DELETE FROM AuthToken t WHERE t.user = :user AND t.tokenType = :type")
    void invalidateTokensByUserAndType(User user, TokenType type);
}
