package com.vellifam.config;
import com.zaxxer.hikari.HikariDataSource;
import org.springframework.context.annotation.*;
import javax.sql.DataSource;
import java.net.URI;
@Configuration
public class DataSourceConfig {
  @Bean public DataSource dataSource() {
    HikariDataSource ds = new HikariDataSource();
    String url = System.getenv("DATABASE_URL");
    if (url != null && !url.isBlank()) {
      if (url.startsWith("jdbc:")) { ds.setJdbcUrl(url); }
      else {
        URI u = URI.create(url.replaceFirst("^postgres(ql)?://", "http://"));
        String[] ui = u.getUserInfo() == null ? new String[]{"",""} : u.getUserInfo().split(":", 2);
        int port = u.getPort() == -1 ? 5432 : u.getPort();
        String q = u.getQuery() == null ? "" : "?" + u.getQuery();
        ds.setJdbcUrl("jdbc:postgresql://" + u.getHost() + ":" + port + u.getPath() + q);
        ds.setUsername(java.net.URLDecoder.decode(ui[0], java.nio.charset.StandardCharsets.UTF_8));
        if (ui.length > 1) ds.setPassword(java.net.URLDecoder.decode(ui[1], java.nio.charset.StandardCharsets.UTF_8));
      }
      ds.setMaximumPoolSize(5);
    } else {
      ds.setJdbcUrl("jdbc:h2:mem:vellifam;DB_CLOSE_DELAY=-1;MODE=PostgreSQL");
      ds.setUsername("sa"); ds.setPassword("");
    }
    return ds;
  }
}
