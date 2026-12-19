package com.vellifam.service;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;
import java.util.Map;
@Service
public class AiClient {
  private final RestClient rc; private final String key;
  public AiClient(@Value("${app.ai-url}") String url, @Value("${app.ai-key}") String key){
    var f = new SimpleClientHttpRequestFactory(); f.setConnectTimeout(10000); f.setReadTimeout(120000);
    rc = RestClient.builder().baseUrl(url).requestFactory(f).build(); this.key = key;
  }
  @SuppressWarnings("unchecked")
  public Map<String,Object> process(byte[] bytes, String filename){
    var body = new LinkedMultiValueMap<String,Object>();
    body.add("file", new ByteArrayResource(bytes){ @Override public String getFilename(){ return filename; } });
    return rc.post().uri("/process").header("X-Internal-Key", key).contentType(MediaType.MULTIPART_FORM_DATA).body(body).retrieve().body(Map.class);
  }
  @SuppressWarnings("unchecked")
  public Map<String,Object> answer(Map<String,Object> req){
    return rc.post().uri("/answer").header("X-Internal-Key", key).contentType(MediaType.APPLICATION_JSON).body(req).retrieve().body(Map.class);
  }
}
