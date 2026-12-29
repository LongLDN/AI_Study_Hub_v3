package com.aistudyhub.service;

import com.aistudyhub.config.WebClientConfig;
import com.aistudyhub.dto.python.PythonQuizGenerateRequest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Properties;
import static org.junit.jupiter.api.Assertions.assertEquals;

@EnabledIfSystemProperty(named="quiz.smoke", matches="true")
class QuizProviderSmokeTest {
    @Test void configuredQuizRoute() throws Exception {
        var env = new Properties();
        try (var reader = Files.newBufferedReader(Path.of(".env"))) { env.load(reader); }
        var url = env.getProperty("DB_URL", "jdbc:postgresql://" + env.getProperty("DB_HOST") + ":" +
                env.getProperty("DB_PORT") + "/" + env.getProperty("DB_NAME"));
        var jdbc = new JdbcTemplate(new DriverManagerDataSource(url, env.getProperty("DB_USERNAME"), env.getProperty("DB_PASSWORD")));
        var gateway = new AiGateway(new WebClientConfig().rawPythonAiWebClient(
                env.getProperty("PYTHON_AI_BASE_URL"), env.getProperty("PYTHON_INTERNAL_API_KEY")),
                new AiRoutingStore(jdbc), new AiConfigCryptoService(env.getProperty("AI_CONFIG_MASTER_KEY"), env.getProperty("AI_CONFIG_LEGACY_MASTER_KEY")));
        var prompt = jdbc.queryForObject("select content from prompt where prompt_key='prompt.quiz_generation'", String.class);
        var text = """
                Basic arithmetic practice. Add, subtract, multiply or divide integers from 1 to 100.
                Use parentheses first, then multiplication and division from left to right, then addition and subtraction from left to right.
                A percentage is the part divided by the whole times 100. A discount reduces a price by the original price times the discount rate.
                The mean of a list is its sum divided by the number of values. The range is the largest value minus the smallest.
                Apply these rules to fresh examples involving prices, shopping, school attendance and distances.
                """;
        var result = gateway.invoke("quiz", new PythonQuizGenerateRequest(null, "Arithmetic.txt", "Arithmetic", text, 20, "Multiple Choice", "Easy", prompt));
        assertEquals(20, ((List<?>)result.get("questions")).size());
    }
}
