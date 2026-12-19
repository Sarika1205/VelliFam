package com.vellifam;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import java.util.Map;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
@SpringBootTest @AutoConfigureMockMvc
class IsolationTest {
  @Autowired MockMvc mvc; ObjectMapper om = new ObjectMapper();
  String register(String email) throws Exception {
    String body = om.writeValueAsString(Map.of("name", "Test " + email, "email", email, "password", "password123"));
    String res = mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    return om.readTree(res).get("token").asText();
  }
  @Test void workspaceIsolation() throws Exception {
    String a = register("a@example.com"), b = register("b@example.com");
    String ws = mvc.perform(get("/api/workspaces").header("Authorization", "Bearer " + a)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    String wid = om.readTree(ws).get(0).get("id").asText();
    mvc.perform(get("/api/workspaces/" + wid + "/people").header("Authorization", "Bearer " + a)).andExpect(status().isOk());
    mvc.perform(get("/api/workspaces/" + wid + "/people").header("Authorization", "Bearer " + b)).andExpect(status().isNotFound());
    mvc.perform(get("/api/workspaces/" + wid + "/dashboard").header("Authorization", "Bearer " + b)).andExpect(status().isNotFound());
    mvc.perform(get("/api/workspaces/" + wid + "/people")).andExpect(status().isUnauthorized());
  }
}
