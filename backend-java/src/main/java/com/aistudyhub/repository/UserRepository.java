package com.aistudyhub.repository;
import com.aistudyhub.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.Query;
import java.util.Optional;
@Repository
public interface UserRepository extends JpaRepository<User, Integer> {
    @Query("select u from User u where lower(u.email) = lower(?1)")
    Optional<User> findByEmail(String email);
    @Query("select count(u) > 0 from User u where lower(u.email) = lower(?1)")
    boolean existsByEmail(String email);
}
