package com.query.backend.config;

import com.query.backend.service.TicketMailer;
import com.query.backend.service.TicketNotice;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.io.TempDir;

import javax.net.ssl.*;
import java.io.*;
import java.net.*;
import java.nio.file.*;
import java.security.KeyStore;
import java.util.*;
import java.util.concurrent.*;
import static java.nio.charset.StandardCharsets.US_ASCII;
import static org.junit.jupiter.api.Assertions.*;

class SmtpCaptureTests {
    // No relay, provider credentials, system trust-store changes or external network.
    private static final String ADDRESS = "tester@example.invalid";
    private static final String USER = "capture";
    private static final String PASSWORD = "synthetic-only";

    @Test
    @Timeout(90)
    void captureAuthenticatedNotices(@TempDir Path dir) throws Exception {
        SSLContext tls = testContext(dir);
        try (var server = new ServerSocket(0, 2, InetAddress.getByName("127.0.0.1"));
             var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            server.setSoTimeout(10000);
            var captured = executor.submit(() -> List.of(receive(server, tls), receive(server, tls)));
            var sender = new MailConfig().smtp("127.0.0.1", server.getLocalPort(), USER, PASSWORD);
            sender.getJavaMailProperties().put("mail.smtp.ssl.socketFactory", tls.getSocketFactory());
            sender.getJavaMailProperties().setProperty("mail.smtp.ssl.socketFactory.fallback", "false");
            var mailer = new TicketMailer(sender, "support@example.invalid");
            String ticket = "TCK-" + UUID.randomUUID();
            mailer.notifyCustomer(new TicketNotice(ADDRESS, ticket, false));
            mailer.notifyCustomer(new TicketNotice(ADDRESS, ticket, true));

            var messages = captured.get(15, TimeUnit.SECONDS);
            assertEquals(List.of("Support ticket received", "Support ticket resolved"),
                List.of(messages.getFirst().getSubject(), messages.getLast().getSubject()));
            for (var message : messages) {
                assertEquals(1, message.getAllRecipients().length);
                assertEquals(ADDRESS, message.getAllRecipients()[0].toString());
                assertEquals("support@example.invalid", message.getFrom()[0].toString());
                assertEquals("Ticket ID: " + ticket + "\nUse this ID and your email on the Ticket Status page.",
                    message.getContent().toString().replace("\r\n", "\n").strip());
            }
        }
    }

    private SSLContext testContext(Path dir) throws Exception {
        Path store = dir.resolve("fixture.p12");
        String tool = System.getProperty("os.name").startsWith("Windows") ? "keytool.exe" : "keytool";
        var process = new ProcessBuilder(Path.of(System.getProperty("java.home"), "bin", tool).toString(),
            "-genkeypair", "-alias", "capture", "-dname", "CN=localhost", "-keyalg", "RSA",
            "-ext", "SAN=IP:127.0.0.1", "-validity", "1", "-storetype", "PKCS12",
            "-keystore", store.toString(), "-storepass", PASSWORD).inheritIO().start();
        assertEquals(0, process.waitFor());
        var keys = KeyStore.getInstance(store.toFile(), PASSWORD.toCharArray());
        var km = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
        km.init(keys, PASSWORD.toCharArray());
        var tm = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
        tm.init(keys);
        var tls = SSLContext.getInstance("TLS");
        tls.init(km.getKeyManagers(), tm.getTrustManagers(), null);
        return tls;
    }

    private MimeMessage receive(ServerSocket server, SSLContext tls) throws Exception {
        try (Socket socket = server.accept()) {
            socket.setSoTimeout(5000);
            var plain = new Conversation(socket);
            plain.reply("220 localhost");
            assertTrue(plain.line().startsWith("EHLO "));
            plain.reply("250-localhost\r\n250 STARTTLS");
            assertEquals("STARTTLS", plain.line());
            plain.reply("220 Begin TLS");
            try (var secure = (SSLSocket) tls.getSocketFactory().createSocket(socket, "127.0.0.1", socket.getPort(), false)) {
                secure.setUseClientMode(false);
                secure.startHandshake();
                var smtp = new Conversation(secure);
                assertTrue(smtp.line().startsWith("EHLO "));
                smtp.reply("250-localhost\r\n250 AUTH LOGIN");
                assertEquals("AUTH LOGIN", smtp.line());
                smtp.reply("334 VXNlcm5hbWU6");
                assertEquals(USER, new String(Base64.getDecoder().decode(smtp.line()), US_ASCII));
                smtp.reply("334 UGFzc3dvcmQ6");
                assertEquals(PASSWORD, new String(Base64.getDecoder().decode(smtp.line()), US_ASCII));
                smtp.reply("235 Authenticated");
                assertEquals("MAIL FROM:<support@example.invalid>", smtp.line());
                smtp.reply("250 OK");
                assertEquals("RCPT TO:<" + ADDRESS + ">", smtp.line());
                smtp.reply("250 OK");
                assertEquals("DATA", smtp.line());
                smtp.reply("354 Send data");
                var raw = new StringBuilder();
                for (String line; !(line = smtp.line()).equals("."); ) raw.append(line).append("\r\n");
                smtp.reply("250 Captured");
                assertEquals("QUIT", smtp.line());
                smtp.reply("221 Goodbye");
                return new MimeMessage(Session.getInstance(new Properties()),
                    new ByteArrayInputStream(raw.toString().getBytes(US_ASCII)));
            }
        }
    }

    private record Conversation(BufferedReader input, OutputStream output) {
        Conversation(Socket socket) throws IOException {
            this(new BufferedReader(new InputStreamReader(socket.getInputStream(), US_ASCII)), socket.getOutputStream());
        }
        String line() throws IOException {
            String value = input.readLine();
            if (value == null) throw new EOFException("Capture session ended early");
            return value;
        }
        void reply(String value) throws IOException {
            output.write((value + "\r\n").getBytes(US_ASCII));
            output.flush();
        }
    }
}
