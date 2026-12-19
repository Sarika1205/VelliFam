# VelliFam — API Contract (source of truth for frontend ⇄ backend ⇄ AI service)

All JSON. Auth: `Authorization: Bearer <JWT>`. Backend base: `/api`. Dates ISO `YYYY-MM-DD`, timestamps ISO-8601.
Every workspace-scoped route checks membership; non-members get 404 (never leak existence across workspaces).
Roles: OWNER > ADMIN > MEMBER > VIEWER; plus EMERGENCY (only emergency workspace, only when grant active).

## Auth
- POST /api/auth/register {name,email,password(min 8)} → {token,user:{id,name,email}}  (also creates "<name>'s Family" workspace as OWNER, and a Person for the user with relation "Self")
- POST /api/auth/login {email,password} → {token,user}
- GET /api/auth/me → {id,name,email}

## Workspaces
- GET /api/workspaces → [{id,name,type:"INDIVIDUAL"|"FAMILY",role}]
- POST /api/workspaces {name,type} → workspace
- GET /api/workspaces/{wid}/members → [{userId,name,email,role,consentGiven}]
- POST /api/workspaces/{wid}/members {email,role} (OWNER/ADMIN; user must exist) → member
- PATCH /api/workspaces/{wid}/members/{userId} {role}
- DELETE /api/workspaces/{wid} (OWNER) — full deletion
- GET /api/workspaces/{wid}/export → JSON of all workspace metadata (no file bytes)

Everything below prefixed `/api/workspaces/{wid}`.

## People
- GET /people → [{id,name,relation,dateOfBirth}] ; POST /people {name,relation,dateOfBirth?} ; PUT/DELETE /people/{id}

## Documents
Document = {id,name,mimeType,size,category,categoryConfidence(0..1),status:"PROCESSING"|"NEEDS_REVIEW"|"VERIFIED"|"FAILED",
 personId|null,folder|null,version,parentDocumentId|null,uploadedAt,pageCount,expiryDate|null,issueDate|null,
 fields:[{id,key,label,value,confidence,page,sourceText,verified,correctedByUser}]}
Categories: IDENTITY, EDUCATION, PROPERTY, INSURANCE, BANK, TAX, MEDICAL, EMPLOYMENT, VEHICLE, LEGAL, OTHER
- GET /documents?q=&category=&personId= → [Document]
- POST /documents multipart: file, personId?, folder?, replacesDocumentId? (new version) → Document (processed synchronously via AI service; FAILED if AI down)
- GET /documents/{id} → Document + pages:[{page,text}]
- PATCH /documents/{id} {category?,personId?,folder?,status?}
- PUT /documents/{id}/fields/{fieldId} {value,verified} (sets correctedByUser if value changed, confidence=1.0 when verified)
- POST /documents/{id}/link → {url,expiresAt}  (url = /api/files/{signedToken}, HMAC-signed, 5 min, no auth header needed)
- GET /api/files/{token} → file bytes (decrypted)
- DELETE /documents/{id}
- GET /documents/{id}/compare/{otherId} → [{key,label,a,b,changed}]
- GET /search?q= → [{documentId,documentName,page,snippet,category}]

## Knowledge graph
- GET /graph → {nodes:[{id,type:"PERSON"|"DOCUMENT"|"PROPERTY"|"BANK_ACCOUNT"|"POLICY"|"LOAN"|"VEHICLE"|"EVENT",label,meta:{}}], edges:[{id,source,target,label}]}
  node ids prefixed: `person:<id>`, `doc:<id>`, `entity:<id>`. Documents auto-link to their person ("owns"/"belongs to").
- GET /entities ; POST /entities {type,name,ownerPersonId?,details?} ; DELETE /entities/{id}
- POST /relations {sourceId,targetId,label} (node ids as above) ; DELETE /relations/{id}
- GET /graph/impact/{nodeId} → {affected:[{id,label,type,reason}]}

## Consistency
- GET /contradictions → [{id,type:"DOB_MISMATCH"|"NAME_MISMATCH"|"ADDRESS_MISMATCH"|"NOMINEE_MISMATCH"|"EXPIRED"|"DUPLICATE",severity:"HIGH"|"MEDIUM"|"LOW",
  explanation,personId|null,a:{documentId,documentName,page,field,value},b:{...}|null,status:"OPEN"|"RESOLVED"|"DISMISSED",resolutionNote}]
  (recomputed on every upload/field edit; never auto-modifies fields)
- POST /contradictions/{id}/resolve {status:"RESOLVED"|"DISMISSED",note}

## Checklists (missing-document detection)
- GET /checklists → [{key,name,description,items:[{label,categories:[],fieldHints:[]}]}]
- GET /checklists/{key}/evaluate?personId= → {key,name,items:[{label,status:"CONFIRMED"|"POSSIBLE"|"MISSING"|"EXPIRED"|"NEEDS_VERIFICATION"|"NOT_APPLICABLE",documentId|null,documentName|null,reason}],disclaimer}
  Templates: insurance_claim, property_transaction, passport_application, education_admission, home_loan, new_job.

## Life events
- GET /life-event-types → [{key,name,icon}] (MARRIAGE,BIRTH,MOVE_HOME,BUY_PROPERTY,NEW_JOB,RETIREMENT,EDUCATION_ADMISSION,INSURANCE_RENEWAL,LOAN_CLOSURE,DEATH)
- POST /life-events {type,personId?,date,notes?} → {id,type,personId,date,relevantDocuments:[{documentId,name,why}],missing:[{label,reason}],tasks:[Task],nextSteps:[string],disclaimer}
- GET /life-events → [same]

## Tasks & reminders
Task = {id,title,description,dueDate,status:"OPEN"|"DONE",assigneeUserId|null,assigneeName|null,documentId|null,lifeEventId|null,priority:"HIGH"|"MEDIUM"|"LOW",completedAt}
- GET /tasks ; POST /tasks ; PATCH /tasks/{id} {status?,assigneeUserId?,dueDate?}
- GET /reminders → [{documentId,documentName,kind:"EXPIRY"|"TASK",dueDate,daysLeft,level:"INFO"|"WARNING"|"URGENT"|"OVERDUE"}]
  levels: >90d INFO, ≤90 WARNING, ≤30 URGENT, <0 OVERDUE. Scheduled job daily also writes notifications.
- GET /calendar.ics?token=… (ICS feed of expiries + tasks) ; POST /calendar/link → {url}

## Dashboard
- GET /dashboard → {readiness:{score(0-100),label,breakdown:[{name,score,weight,detail}],note:"Reflects documented completeness and pending tasks, not legal validity."},
  counts:{documents,people,needsReview,openTasks,contradictions,expiringSoon},expiring:[reminder],tasks:[Task],recentDocuments:[Document(no fields)],missing:[{checklist,label}]}

## Assistant
- POST /assistant/ask {question} → {answer,grounded:boolean,citations:[{documentId,documentName,page,text,date|null}]}
  Backend retrieves chunks + structured fields for the workspace, sends to AI service /answer. Document text is untrusted data.

## Emergency & succession
- GET /emergency → {contacts:[{name,phone,relation}],instructions,documentLocations:[{label,location}],representatives:[{name,relation,contact}],insuranceSummary}
- PUT /emergency (OWNER/ADMIN) same shape
- GET /emergency/grants ; POST /emergency/grants {userId,reason,expiresAt} (OWNER only) ; DELETE /emergency/grants/{id}
  Never stores passwords/keys (validated: rejects fields matching password|pin|cvv|otp patterns).

## Audit
- GET /audit → [{id,at,userName,action,targetType,targetId,detail,ip}]  (OWNER/ADMIN)

---
## AI service (Python FastAPI, internal; header `X-Internal-Key`)
- GET /health
- POST /process multipart file → {pages:[{page,text}],category,categoryConfidence,fields:[{key,label,value,confidence,page,sourceText}],method:"pdf-text"|"ocr"|"docx"|"text"|"spreadsheet",warnings:[]}
  field keys: name, date_of_birth, issue_date, expiry_date, document_number, policy_number, pan_number(masked), aadhaar_last4 (only last 4 kept!), nominee, amount, institution, address, property_id, vehicle_number, account_number(masked), sum_assured, premium
- POST /answer {question, chunks:[{documentId,documentName,page,text}], facts:[{documentId,documentName,page,key,value,verified}]} → {answer,grounded,citations:[{documentId,documentName,page,text}]}
- POST /classify {text} → {category,confidence}
