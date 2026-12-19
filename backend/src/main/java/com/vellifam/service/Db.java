package com.vellifam.service;
import jakarta.persistence.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;
@Service @Transactional
public class Db {
  @PersistenceContext EntityManager em;
  public <T> T save(T e){ return em.merge(e); }
  public <T> Optional<T> find(Class<T> c, Object id){ return id == null ? Optional.empty() : Optional.ofNullable(em.find(c, id)); }
  public <T> List<T> list(Class<T> c, String where, Object... p){
    TypedQuery<T> q = em.createQuery("select e from " + c.getSimpleName() + " e" + (where == null || where.isBlank() ? "" : " where " + where), c);
    for (int i = 0; i < p.length; i++) q.setParameter(i + 1, p[i]);
    return q.getResultList();
  }
  public <T> Optional<T> one(Class<T> c, String where, Object... p){ var l = list(c, where, p); return l.isEmpty() ? Optional.empty() : Optional.of(l.get(0)); }
  public int deleteWhere(Class<?> c, String where, Object... p){
    Query q = em.createQuery("delete from " + c.getSimpleName() + " e where " + where);
    for (int i = 0; i < p.length; i++) q.setParameter(i + 1, p[i]);
    return q.executeUpdate();
  }
  public void remove(Object e){ em.remove(em.contains(e) ? e : em.merge(e)); }
  public long count(Class<?> c, String where, Object... p){
    var q = em.createQuery("select count(e) from " + c.getSimpleName() + " e where " + where, Long.class);
    for (int i = 0; i < p.length; i++) q.setParameter(i + 1, p[i]);
    return q.getSingleResult();
  }
}
