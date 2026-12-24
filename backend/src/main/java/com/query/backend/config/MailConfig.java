package com.query.backend.config;

import java.util.Properties;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.util.Assert;

@Configuration
@Profile("!staging & !render")
@ConditionalOnProperty(name = "app.mail-enabled", havingValue = "true")
public class MailConfig {
    @Bean
    ThreadPoolTaskExecutor mailExecutor() {
        var executor = new ThreadPoolTaskExecutor();
        executor.setThreadNamePrefix("ticket-mail-");
        executor.setCorePoolSize(2);
        executor.setMaxPoolSize(2);
        executor.setQueueCapacity(100);
        executor.setWaitForTasksToCompleteOnShutdown(true);
        executor.setAwaitTerminationSeconds(5);
        return executor;
    }

    @Bean
    JavaMailSenderImpl smtp(@Value("${SMTP_HOST}") String host,
                            @Value("${SMTP_PORT:587}") int port,
                            @Value("${SMTP_USERNAME}") String user,
                            @Value("${SMTP_PASSWORD}") String password) {
        Assert.hasText(host, "Missing SMTP_HOST");
        Assert.hasText(user, "Missing SMTP_USERNAME");
        Assert.hasText(password, "Missing SMTP_PASSWORD");
        JavaMailSenderImpl sender = new JavaMailSenderImpl();
        sender.setHost(host);
        sender.setPort(port);
        sender.setUsername(user);
        sender.setPassword(password);
        sender.setDefaultEncoding("UTF-8");
        Properties options = sender.getJavaMailProperties();
        options.setProperty("mail.smtp.auth", "true");
        options.setProperty("mail.smtp.starttls.enable", "true");
        options.setProperty("mail.smtp.starttls.required", "true");
        options.setProperty("mail.smtp.ssl.checkserveridentity", "true");
        options.setProperty("mail.smtp.connectiontimeout", "3000");
        options.setProperty("mail.smtp.timeout", "4000");
        options.setProperty("mail.smtp.writetimeout", "4000");
        return sender;
    }
}
