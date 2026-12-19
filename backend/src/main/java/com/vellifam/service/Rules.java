package com.vellifam.service;
import java.util.*;
import static com.vellifam.service.Views.m;
/** Hardcoded checklist templates and life-event rule definitions (configurable in code). */
public final class Rules {
  private Rules(){}
  public static final String DISCLAIMER = "Informational only — not legal or financial advice. Verify requirements with the relevant authority.";
  public record Item(String label, List<String> categories, List<String> fieldHints){}
  public record Checklist(String key, String name, String description, List<Item> items){}
  static Item i(String l, String cats, String hints){ return new Item(l, List.of(cats.split(",")), hints.isEmpty() ? List.of() : List.of(hints.split(","))); }
  public static final List<Checklist> CHECKLISTS = List.of(
    new Checklist("insurance_claim", "Insurance claim", "Documents typically needed to file an insurance claim", List.of(i("Insurance policy document","INSURANCE","policy_number"), i("Identity proof","IDENTITY","name"), i("Bank account details","BANK","account_number"), i("Medical records / bills","MEDICAL",""))),
    new Checklist("property_transaction", "Property transaction", "Buying or selling property", List.of(i("Property registration / title","PROPERTY","property_id"), i("Identity proof","IDENTITY","name"), i("Tax records","TAX",""), i("Loan agreement (if any)","LEGAL,BANK",""))),
    new Checklist("passport_application", "Passport application", "Applying for or renewing a passport", List.of(i("Proof of identity","IDENTITY","name"), i("Proof of date of birth","IDENTITY,EDUCATION","date_of_birth"), i("Proof of address","IDENTITY,BANK","address"))),
    new Checklist("education_admission", "Education admission", "School or college admission", List.of(i("Previous qualification certificates","EDUCATION",""), i("Identity proof","IDENTITY","name"), i("Birth / age proof","IDENTITY","date_of_birth"), i("Medical / fitness certificate","MEDICAL",""))),
    new Checklist("home_loan", "Home loan", "Applying for a home loan", List.of(i("Identity proof","IDENTITY","name"), i("Income / employment proof","EMPLOYMENT",""), i("Tax returns","TAX",""), i("Bank statements","BANK",""), i("Property documents","PROPERTY","property_id"))),
    new Checklist("new_job", "New job", "Joining a new employer", List.of(i("Identity proof","IDENTITY","name"), i("Educational certificates","EDUCATION",""), i("Previous employment records","EMPLOYMENT",""), i("Bank account details","BANK","account_number"), i("PAN / tax record","TAX,IDENTITY","pan_number"))));
  public record Task(String title, int dueOffsetDays, String priority){}
  public record EventType(String key, String name, String icon, List<String> categories, List<String> checklists, List<Task> tasks, List<String> nextSteps){}
  static Task t(String s, int d, String p){ return new Task(s, d, p); }
  public static final List<EventType> EVENTS = List.of(
    new EventType("MARRIAGE","Marriage","heart", List.of("IDENTITY","INSURANCE","BANK"), List.of("passport_application"), List.of(t("Obtain marriage certificate",30,"HIGH"), t("Update nominee on insurance policies",45,"HIGH"), t("Update nominee on bank accounts",45,"MEDIUM")), List.of("Register the marriage with the local authority","Review address and name changes across identity documents")),
    new EventType("BIRTH","Birth of a child","baby", List.of("IDENTITY","MEDICAL","INSURANCE"), List.of(), List.of(t("Register birth and obtain birth certificate",21,"HIGH"), t("Add child to health insurance",30,"HIGH"), t("Update nominees",60,"MEDIUM")), List.of("Keep hospital discharge records safe","Plan for the child's identity documents")),
    new EventType("MOVE_HOME","Moving home","home", List.of("IDENTITY","BANK","VEHICLE","INSURANCE"), List.of(), List.of(t("Update address with bank",30,"MEDIUM"), t("Update address on identity documents",60,"MEDIUM"), t("Update vehicle registration address",60,"LOW")), List.of("Collect a new address proof","Inform insurers of the new address")),
    new EventType("BUY_PROPERTY","Buying property","building", List.of("PROPERTY","BANK","TAX","LEGAL","IDENTITY"), List.of("property_transaction","home_loan"), List.of(t("Verify title documents",14,"HIGH"), t("Arrange property insurance",45,"MEDIUM"), t("Register the sale deed",60,"HIGH")), List.of("Store the registered deed and loan papers together","Link the property to its owner in the family graph")),
    new EventType("NEW_JOB","New job","briefcase", List.of("EMPLOYMENT","EDUCATION","IDENTITY","BANK","TAX"), List.of("new_job"), List.of(t("Submit joining documents",7,"HIGH"), t("Update nominee for employer benefits",30,"MEDIUM")), List.of("Keep the offer letter and relieving letter","Review employer insurance coverage")),
    new EventType("RETIREMENT","Retirement","sun", List.of("EMPLOYMENT","BANK","INSURANCE","TAX"), List.of(), List.of(t("Collect retirement benefit statements",30,"HIGH"), t("Review health insurance continuity",30,"HIGH"), t("Update emergency workspace",60,"MEDIUM")), List.of("Review pension and nominee details","Consolidate bank accounts if useful")),
    new EventType("EDUCATION_ADMISSION","Education admission","school", List.of("EDUCATION","IDENTITY","MEDICAL"), List.of("education_admission"), List.of(t("Gather previous certificates",7,"HIGH"), t("Prepare fee payment records",14,"MEDIUM")), List.of("Keep admission receipts")),
    new EventType("INSURANCE_RENEWAL","Insurance renewal","shield", List.of("INSURANCE","MEDICAL","IDENTITY"), List.of(), List.of(t("Review policy terms and premium",7,"MEDIUM"), t("Confirm nominee details",7,"MEDIUM"), t("Pay renewal premium",14,"HIGH")), List.of("Upload the renewed policy as a new version")),
    new EventType("LOAN_CLOSURE","Loan closure","check", List.of("BANK","PROPERTY","LEGAL"), List.of(), List.of(t("Obtain no-dues certificate",14,"HIGH"), t("Collect original property documents",30,"HIGH"), t("Remove lien / charge records",60,"MEDIUM")), List.of("Store the closure letter with the property records")),
    new EventType("DEATH","Death of a family member","flower", List.of("IDENTITY","INSURANCE","BANK","PROPERTY","LEGAL"), List.of("insurance_claim"), List.of(t("Obtain death certificate",14,"HIGH"), t("Notify insurers and file claims",30,"HIGH"), t("Notify banks and update nominees",30,"HIGH"), t("Review will and succession documents",60,"MEDIUM")), List.of("Open the emergency workspace for representatives","Seek professional advice on succession")));
  public static EventType event(String k){ return EVENTS.stream().filter(e -> e.key().equals(k)).findFirst().orElse(null); }
  public static Checklist checklist(String k){ return CHECKLISTS.stream().filter(e -> e.key().equals(k)).findFirst().orElse(null); }
  public static Map<String,Object> view(Checklist c){ return m("key", c.key(), "name", c.name(), "description", c.description(), "items", c.items().stream().map(x -> m("label", x.label(), "categories", x.categories(), "fieldHints", x.fieldHints())).toList()); }
}
