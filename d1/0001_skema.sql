-- Dibuat oleh scripts/d1-schema.mts dari migrasi 20261227060000_developer_settings. Jangan disunting langsung.

CREATE TABLE "_State" (
  "id" INTEGER PRIMARY KEY CHECK ("id" = 1),
  "mode" TEXT NOT NULL DEFAULT 'd1' CHECK ("mode" IN ('d1', 'supabase', 'cadangan')),
  "schema" TEXT NOT NULL,
  "capture" INTEGER NOT NULL DEFAULT 1,
  "lockHolder" TEXT,
  "lockUntil" INTEGER NOT NULL DEFAULT 0,
  "primaryUrl" TEXT,
  "since" INTEGER NOT NULL DEFAULT 0,
  "healthy" INTEGER NOT NULL DEFAULT 0,
  "manual" INTEGER NOT NULL DEFAULT 0,
  "lastError" TEXT,
  "lastCheckAt" INTEGER,
  "lastCopyAt" INTEGER,
  "lastCronAt" INTEGER,
  "webUrl" TEXT
);
INSERT INTO "_State" ("id", "schema") VALUES (1, '20261227060000_developer_settings');
CREATE TABLE "_Change" ("seq" INTEGER PRIMARY KEY AUTOINCREMENT, "tx" TEXT NOT NULL, "tbl" TEXT NOT NULL, "pk" TEXT NOT NULL, "op" TEXT NOT NULL, "old" TEXT);
CREATE INDEX "_Change_tx" ON "_Change" ("tx");
CREATE TABLE "_Conflict" ("id" INTEGER PRIMARY KEY AUTOINCREMENT, "at" INTEGER NOT NULL, "tbl" TEXT NOT NULL, "pk" TEXT NOT NULL, "kept" TEXT, "lost" TEXT);
CREATE TABLE "_Event" ("id" INTEGER PRIMARY KEY AUTOINCREMENT, "at" INTEGER NOT NULL, "text" TEXT NOT NULL);
CREATE TABLE "_Limit" ("key" TEXT PRIMARY KEY, "count" INTEGER NOT NULL, "resetAt" INTEGER NOT NULL);
CREATE TABLE "_Guard" ("id" INTEGER PRIMARY KEY, "ok" INTEGER NOT NULL);
CREATE TABLE "User" (
  "id" TEXT NOT NULL,
  "name" TEXT,
  "email" TEXT NOT NULL,
  "emailVerified" TEXT,
  "image" TEXT,
  "passwordHash" TEXT,
  "role" TEXT NOT NULL DEFAULT 'STUDENT',
  "isDemoSandbox" INTEGER NOT NULL DEFAULT false,
  "createdAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updatedAt" TEXT NOT NULL,
  PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "User_email_key" ON "User" (email);
CREATE TRIGGER "User_catat_i" AFTER INSERT ON "User" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'User', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "User_catat_u" AFTER UPDATE ON "User" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'User', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'name', OLD."name", 'email', OLD."email", 'emailVerified', OLD."emailVerified", 'image', OLD."image", 'passwordHash', OLD."passwordHash", 'role', OLD."role", 'isDemoSandbox', OLD."isDemoSandbox", 'createdAt', OLD."createdAt", 'updatedAt', OLD."updatedAt") FROM "_State"; END;
CREATE TRIGGER "User_catat_d" AFTER DELETE ON "User" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'User', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'name', OLD."name", 'email', OLD."email", 'emailVerified', OLD."emailVerified", 'image', OLD."image", 'passwordHash', OLD."passwordHash", 'role', OLD."role", 'isDemoSandbox', OLD."isDemoSandbox", 'createdAt', OLD."createdAt", 'updatedAt', OLD."updatedAt") FROM "_State"; END;
CREATE TABLE "Account" (
  "userId" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "providerAccountId" TEXT NOT NULL,
  "refresh_token" TEXT,
  "access_token" TEXT,
  "expires_at" INTEGER,
  "token_type" TEXT,
  "scope" TEXT,
  "id_token" TEXT,
  "session_state" TEXT,
  PRIMARY KEY ("provider", "providerAccountId"),
  CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "Account_userId_idx" ON "Account" ("userId");
CREATE TRIGGER "Account_catat_i" AFTER INSERT ON "Account" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Account', json_array(NEW."provider", NEW."providerAccountId"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "Account_catat_u" AFTER UPDATE ON "Account" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."provider", OLD."providerAccountId") <> json_array(NEW."provider", NEW."providerAccountId"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Account', json_array(NEW."provider", NEW."providerAccountId"), 'U', json_object('userId', OLD."userId", 'type', OLD."type", 'provider', OLD."provider", 'providerAccountId', OLD."providerAccountId", 'refresh_token', OLD."refresh_token", 'access_token', OLD."access_token", 'expires_at', OLD."expires_at", 'token_type', OLD."token_type", 'scope', OLD."scope", 'id_token', OLD."id_token", 'session_state', OLD."session_state") FROM "_State"; END;
CREATE TRIGGER "Account_catat_d" AFTER DELETE ON "Account" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Account', json_array(OLD."provider", OLD."providerAccountId"), 'D', json_object('userId', OLD."userId", 'type', OLD."type", 'provider', OLD."provider", 'providerAccountId', OLD."providerAccountId", 'refresh_token', OLD."refresh_token", 'access_token', OLD."access_token", 'expires_at', OLD."expires_at", 'token_type', OLD."token_type", 'scope', OLD."scope", 'id_token', OLD."id_token", 'session_state', OLD."session_state") FROM "_State"; END;
CREATE TABLE "Classroom" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "courseName" TEXT NOT NULL,
  "semester" TEXT NOT NULL,
  "joinCode" TEXT NOT NULL,
  "isDemoSandbox" INTEGER NOT NULL DEFAULT false,
  "archivedAt" TEXT,
  "createdAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY ("id")
);
CREATE INDEX "Classroom_isDemoSandbox_idx" ON "Classroom" ("isDemoSandbox");
CREATE UNIQUE INDEX "Classroom_joinCode_key" ON "Classroom" ("joinCode");
CREATE TRIGGER "Classroom_catat_i" AFTER INSERT ON "Classroom" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Classroom', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "Classroom_catat_u" AFTER UPDATE ON "Classroom" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Classroom', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'name', OLD."name", 'courseName', OLD."courseName", 'semester', OLD."semester", 'joinCode', OLD."joinCode", 'isDemoSandbox', OLD."isDemoSandbox", 'archivedAt', OLD."archivedAt", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TRIGGER "Classroom_catat_d" AFTER DELETE ON "Classroom" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Classroom', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'name', OLD."name", 'courseName', OLD."courseName", 'semester', OLD."semester", 'joinCode', OLD."joinCode", 'isDemoSandbox', OLD."isDemoSandbox", 'archivedAt', OLD."archivedAt", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TABLE "Stage" (
  "id" TEXT NOT NULL,
  "classId" TEXT NOT NULL,
  "number" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "target" REAL NOT NULL,
  "deliverable" TEXT NOT NULL,
  "requirement" TEXT NOT NULL,
  "evaluationWindow" TEXT NOT NULL,
  "assessmentDueAt" TEXT,
  PRIMARY KEY ("id"),
  CONSTRAINT "Stage_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "Stage_classId_number_key" ON "Stage" ("classId", number);
CREATE TRIGGER "Stage_catat_i" AFTER INSERT ON "Stage" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Stage', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "Stage_catat_u" AFTER UPDATE ON "Stage" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Stage', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'classId', OLD."classId", 'number', OLD."number", 'name', OLD."name", 'target', OLD."target", 'deliverable', OLD."deliverable", 'requirement', OLD."requirement", 'evaluationWindow', OLD."evaluationWindow", 'assessmentDueAt', OLD."assessmentDueAt") FROM "_State"; END;
CREATE TRIGGER "Stage_catat_d" AFTER DELETE ON "Stage" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Stage', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'classId', OLD."classId", 'number', OLD."number", 'name', OLD."name", 'target', OLD."target", 'deliverable', OLD."deliverable", 'requirement', OLD."requirement", 'evaluationWindow', OLD."evaluationWindow", 'assessmentDueAt', OLD."assessmentDueAt") FROM "_State"; END;
CREATE TABLE "Meeting" (
  "id" TEXT NOT NULL,
  "classId" TEXT NOT NULL,
  "stageId" TEXT NOT NULL,
  "number" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "shortTitle" TEXT NOT NULL,
  "objective" TEXT NOT NULL,
  "output" TEXT NOT NULL,
  "materialNote" TEXT NOT NULL,
  "note" TEXT,
  "durationMin" INTEGER NOT NULL DEFAULT 150,
  "startsAt" TEXT,
  "opensAt" TEXT,
  PRIMARY KEY ("id"),
  CONSTRAINT "Meeting_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "Meeting_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "Stage"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "Meeting_classId_number_key" ON "Meeting" ("classId", number);
CREATE INDEX "Meeting_startsAt_idx" ON "Meeting" ("startsAt");
CREATE TRIGGER "Meeting_catat_i" AFTER INSERT ON "Meeting" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Meeting', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "Meeting_catat_u" AFTER UPDATE ON "Meeting" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Meeting', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'classId', OLD."classId", 'stageId', OLD."stageId", 'number', OLD."number", 'title', OLD."title", 'shortTitle', OLD."shortTitle", 'objective', OLD."objective", 'output', OLD."output", 'materialNote', OLD."materialNote", 'note', OLD."note", 'durationMin', OLD."durationMin", 'startsAt', OLD."startsAt", 'opensAt', OLD."opensAt") FROM "_State"; END;
CREATE TRIGGER "Meeting_catat_d" AFTER DELETE ON "Meeting" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Meeting', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'classId', OLD."classId", 'stageId', OLD."stageId", 'number', OLD."number", 'title', OLD."title", 'shortTitle', OLD."shortTitle", 'objective', OLD."objective", 'output', OLD."output", 'materialNote', OLD."materialNote", 'note', OLD."note", 'durationMin', OLD."durationMin", 'startsAt', OLD."startsAt", 'opensAt', OLD."opensAt") FROM "_State"; END;
CREATE TABLE "AgendaItem" (
  "id" TEXT NOT NULL,
  "meetingId" TEXT NOT NULL,
  "order" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "minutes" INTEGER NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "AgendaItem_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "AgendaItem_meetingId_order_key" ON "AgendaItem" ("meetingId", "order");
CREATE TRIGGER "AgendaItem_catat_i" AFTER INSERT ON "AgendaItem" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'AgendaItem', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "AgendaItem_catat_u" AFTER UPDATE ON "AgendaItem" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'AgendaItem', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'meetingId', OLD."meetingId", 'order', OLD."order", 'title', OLD."title", 'description', OLD."description", 'minutes', OLD."minutes") FROM "_State"; END;
CREATE TRIGGER "AgendaItem_catat_d" AFTER DELETE ON "AgendaItem" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'AgendaItem', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'meetingId', OLD."meetingId", 'order', OLD."order", 'title', OLD."title", 'description', OLD."description", 'minutes', OLD."minutes") FROM "_State"; END;
CREATE TABLE "Team" (
  "id" TEXT NOT NULL,
  "classId" TEXT NOT NULL,
  "number" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "leaderId" TEXT,
  "productTitle" TEXT,
  "productBrief" TEXT,
  "targetGrade" TEXT,
  "partnerSchool" TEXT,
  PRIMARY KEY ("id"),
  CONSTRAINT "Team_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "Team_leaderId_fkey" FOREIGN KEY ("leaderId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL
);
CREATE UNIQUE INDEX "Team_classId_number_key" ON "Team" ("classId", number);
CREATE TRIGGER "Team_catat_i" AFTER INSERT ON "Team" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Team', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "Team_catat_u" AFTER UPDATE ON "Team" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Team', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'classId', OLD."classId", 'number', OLD."number", 'name', OLD."name", 'leaderId', OLD."leaderId", 'productTitle', OLD."productTitle", 'productBrief', OLD."productBrief", 'targetGrade', OLD."targetGrade", 'partnerSchool', OLD."partnerSchool") FROM "_State"; END;
CREATE TRIGGER "Team_catat_d" AFTER DELETE ON "Team" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Team', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'classId', OLD."classId", 'number', OLD."number", 'name', OLD."name", 'leaderId', OLD."leaderId", 'productTitle', OLD."productTitle", 'productBrief', OLD."productBrief", 'targetGrade', OLD."targetGrade", 'partnerSchool', OLD."partnerSchool") FROM "_State"; END;
CREATE TABLE "TeamStageWork" (
  "id" TEXT NOT NULL,
  "teamId" TEXT NOT NULL,
  "stageId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "tpackContent" TEXT NOT NULL DEFAULT '',
  "tpackPedagogy" TEXT NOT NULL DEFAULT '',
  "tpackTechnology" TEXT NOT NULL DEFAULT '',
  "externalUrl" TEXT,
  "submittedAt" TEXT,
  "submittedById" TEXT,
  "updatedAt" TEXT NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "TeamStageWork_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "Stage"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "TeamStageWork_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT "TeamStageWork_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "TeamStageWork_teamId_stageId_key" ON "TeamStageWork" ("teamId", "stageId");
CREATE TRIGGER "TeamStageWork_catat_i" AFTER INSERT ON "TeamStageWork" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'TeamStageWork', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "TeamStageWork_catat_u" AFTER UPDATE ON "TeamStageWork" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'TeamStageWork', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'teamId', OLD."teamId", 'stageId', OLD."stageId", 'status', OLD."status", 'tpackContent', OLD."tpackContent", 'tpackPedagogy', OLD."tpackPedagogy", 'tpackTechnology', OLD."tpackTechnology", 'externalUrl', OLD."externalUrl", 'submittedAt', OLD."submittedAt", 'submittedById', OLD."submittedById", 'updatedAt', OLD."updatedAt") FROM "_State"; END;
CREATE TRIGGER "TeamStageWork_catat_d" AFTER DELETE ON "TeamStageWork" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'TeamStageWork', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'teamId', OLD."teamId", 'stageId', OLD."stageId", 'status', OLD."status", 'tpackContent', OLD."tpackContent", 'tpackPedagogy', OLD."tpackPedagogy", 'tpackTechnology', OLD."tpackTechnology", 'externalUrl', OLD."externalUrl", 'submittedAt', OLD."submittedAt", 'submittedById', OLD."submittedById", 'updatedAt', OLD."updatedAt") FROM "_State"; END;
CREATE TABLE "AiNote" (
  "id" TEXT NOT NULL,
  "workId" TEXT NOT NULL,
  "tool" TEXT NOT NULL,
  "assistedPart" TEXT NOT NULL,
  "verification" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY ("id"),
  CONSTRAINT "AiNote_workId_fkey" FOREIGN KEY ("workId") REFERENCES "TeamStageWork"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "AiNote_workId_idx" ON "AiNote" ("workId");
CREATE TRIGGER "AiNote_catat_i" AFTER INSERT ON "AiNote" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'AiNote', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "AiNote_catat_u" AFTER UPDATE ON "AiNote" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'AiNote', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'workId', OLD."workId", 'tool', OLD."tool", 'assistedPart', OLD."assistedPart", 'verification', OLD."verification", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TRIGGER "AiNote_catat_d" AFTER DELETE ON "AiNote" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'AiNote', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'workId', OLD."workId", 'tool', OLD."tool", 'assistedPart', OLD."assistedPart", 'verification', OLD."verification", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TABLE "ClassInvite" (
  "id" TEXT NOT NULL,
  "classId" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "acceptedAt" TEXT,
  "createdAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY ("id"),
  CONSTRAINT "ClassInvite_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "ClassInvite_classId_email_key" ON "ClassInvite" ("classId", email);
CREATE TRIGGER "ClassInvite_catat_i" AFTER INSERT ON "ClassInvite" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ClassInvite', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "ClassInvite_catat_u" AFTER UPDATE ON "ClassInvite" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ClassInvite', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'classId', OLD."classId", 'email', OLD."email", 'acceptedAt', OLD."acceptedAt", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TRIGGER "ClassInvite_catat_d" AFTER DELETE ON "ClassInvite" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ClassInvite', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'classId', OLD."classId", 'email', OLD."email", 'acceptedAt', OLD."acceptedAt", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TABLE "ClassLecturer" (
  "classId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  PRIMARY KEY ("classId", "userId"),
  CONSTRAINT "ClassLecturer_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "ClassLecturer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "ClassLecturer_userId_idx" ON "ClassLecturer" ("userId");
CREATE TRIGGER "ClassLecturer_catat_i" AFTER INSERT ON "ClassLecturer" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ClassLecturer', json_array(NEW."classId", NEW."userId"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "ClassLecturer_catat_u" AFTER UPDATE ON "ClassLecturer" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."classId", OLD."userId") <> json_array(NEW."classId", NEW."userId"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ClassLecturer', json_array(NEW."classId", NEW."userId"), 'U', json_object('classId', OLD."classId", 'userId', OLD."userId") FROM "_State"; END;
CREATE TRIGGER "ClassLecturer_catat_d" AFTER DELETE ON "ClassLecturer" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ClassLecturer', json_array(OLD."classId", OLD."userId"), 'D', json_object('classId', OLD."classId", 'userId', OLD."userId") FROM "_State"; END;
CREATE TABLE "Enrollment" (
  "id" TEXT NOT NULL,
  "classId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "studentNumber" TEXT,
  "isActive" INTEGER NOT NULL DEFAULT true,
  "reminderChoice" TEXT NOT NULL DEFAULT 'EVENING_BEFORE',
  "joinedAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY ("id"),
  CONSTRAINT "Enrollment_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "Enrollment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "Enrollment_classId_userId_key" ON "Enrollment" ("classId", "userId");
CREATE INDEX "Enrollment_userId_idx" ON "Enrollment" ("userId");
CREATE TRIGGER "Enrollment_catat_i" AFTER INSERT ON "Enrollment" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Enrollment', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "Enrollment_catat_u" AFTER UPDATE ON "Enrollment" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Enrollment', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'classId', OLD."classId", 'userId', OLD."userId", 'studentNumber', OLD."studentNumber", 'isActive', OLD."isActive", 'reminderChoice', OLD."reminderChoice", 'joinedAt', OLD."joinedAt") FROM "_State"; END;
CREATE TRIGGER "Enrollment_catat_d" AFTER DELETE ON "Enrollment" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Enrollment', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'classId', OLD."classId", 'userId', OLD."userId", 'studentNumber', OLD."studentNumber", 'isActive', OLD."isActive", 'reminderChoice', OLD."reminderChoice", 'joinedAt', OLD."joinedAt") FROM "_State"; END;
CREATE TABLE "Unit" (
  "id" TEXT NOT NULL,
  "classId" TEXT NOT NULL,
  "number" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "fieldTask" TEXT NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "Unit_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "Unit_classId_number_key" ON "Unit" ("classId", number);
CREATE TRIGGER "Unit_catat_i" AFTER INSERT ON "Unit" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Unit', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "Unit_catat_u" AFTER UPDATE ON "Unit" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Unit', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'classId', OLD."classId", 'number', OLD."number", 'title', OLD."title", 'description', OLD."description", 'fieldTask', OLD."fieldTask") FROM "_State"; END;
CREATE TRIGGER "Unit_catat_d" AFTER DELETE ON "Unit" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Unit', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'classId', OLD."classId", 'number', OLD."number", 'title', OLD."title", 'description', OLD."description", 'fieldTask', OLD."fieldTask") FROM "_State"; END;
CREATE TABLE "ForumPost" (
  "id" TEXT NOT NULL,
  "classId" TEXT NOT NULL,
  "unitId" TEXT NOT NULL,
  "authorId" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updatedAt" TEXT NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "ForumPost_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "ForumPost_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "ForumPost_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "ForumPost_classId_idx" ON "ForumPost" ("classId");
CREATE INDEX "ForumPost_unitId_authorId_idx" ON "ForumPost" ("unitId", "authorId");
CREATE TRIGGER "ForumPost_catat_i" AFTER INSERT ON "ForumPost" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ForumPost', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "ForumPost_catat_u" AFTER UPDATE ON "ForumPost" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ForumPost', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'classId', OLD."classId", 'unitId', OLD."unitId", 'authorId', OLD."authorId", 'body', OLD."body", 'createdAt', OLD."createdAt", 'updatedAt', OLD."updatedAt") FROM "_State"; END;
CREATE TRIGGER "ForumPost_catat_d" AFTER DELETE ON "ForumPost" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ForumPost', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'classId', OLD."classId", 'unitId', OLD."unitId", 'authorId', OLD."authorId", 'body', OLD."body", 'createdAt', OLD."createdAt", 'updatedAt', OLD."updatedAt") FROM "_State"; END;
CREATE TABLE "Skill" (
  "key" TEXT NOT NULL,
  "order" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  PRIMARY KEY ("key")
);
CREATE UNIQUE INDEX "Skill_order_key" ON "Skill" ("order");
CREATE TRIGGER "Skill_catat_i" AFTER INSERT ON "Skill" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Skill', json_array(NEW."key"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "Skill_catat_u" AFTER UPDATE ON "Skill" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."key") <> json_array(NEW."key"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Skill', json_array(NEW."key"), 'U', json_object('key', OLD."key", 'order', OLD."order", 'name', OLD."name") FROM "_State"; END;
CREATE TRIGGER "Skill_catat_d" AFTER DELETE ON "Skill" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Skill', json_array(OLD."key"), 'D', json_object('key', OLD."key", 'order', OLD."order", 'name', OLD."name") FROM "_State"; END;
CREATE TABLE "ImprovementAction" (
  "id" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "stageId" TEXT NOT NULL,
  "skillKey" TEXT NOT NULL,
  "requestNote" TEXT,
  "action" TEXT,
  "visibleAt" TEXT,
  "requestedAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "submittedAt" TEXT,
  PRIMARY KEY ("id"),
  CONSTRAINT "ImprovementAction_skillKey_fkey" FOREIGN KEY ("skillKey") REFERENCES "Skill"(key) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT "ImprovementAction_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "Stage"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "ImprovementAction_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "ImprovementAction_studentId_stageId_skillKey_key" ON "ImprovementAction" ("studentId", "stageId", "skillKey");
CREATE TRIGGER "ImprovementAction_catat_i" AFTER INSERT ON "ImprovementAction" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ImprovementAction', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "ImprovementAction_catat_u" AFTER UPDATE ON "ImprovementAction" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ImprovementAction', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'studentId', OLD."studentId", 'stageId', OLD."stageId", 'skillKey', OLD."skillKey", 'requestNote', OLD."requestNote", 'action', OLD."action", 'visibleAt', OLD."visibleAt", 'requestedAt', OLD."requestedAt", 'submittedAt', OLD."submittedAt") FROM "_State"; END;
CREATE TRIGGER "ImprovementAction_catat_d" AFTER DELETE ON "ImprovementAction" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ImprovementAction', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'studentId', OLD."studentId", 'stageId', OLD."stageId", 'skillKey', OLD."skillKey", 'requestNote', OLD."requestNote", 'action', OLD."action", 'visibleAt', OLD."visibleAt", 'requestedAt', OLD."requestedAt", 'submittedAt', OLD."submittedAt") FROM "_State"; END;
CREATE TABLE "MeetingActivity" (
  "id" TEXT NOT NULL,
  "meetingId" TEXT NOT NULL,
  "moment" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "tools" TEXT NOT NULL,
  "skills" TEXT NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "MeetingActivity_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "MeetingActivity_meetingId_moment_key" ON "MeetingActivity" ("meetingId", moment);
CREATE TRIGGER "MeetingActivity_catat_i" AFTER INSERT ON "MeetingActivity" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'MeetingActivity', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "MeetingActivity_catat_u" AFTER UPDATE ON "MeetingActivity" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'MeetingActivity', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'meetingId', OLD."meetingId", 'moment', OLD."moment", 'label', OLD."label", 'description', OLD."description", 'tools', OLD."tools", 'skills', OLD."skills") FROM "_State"; END;
CREATE TRIGGER "MeetingActivity_catat_d" AFTER DELETE ON "MeetingActivity" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'MeetingActivity', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'meetingId', OLD."meetingId", 'moment', OLD."moment", 'label', OLD."label", 'description', OLD."description", 'tools', OLD."tools", 'skills', OLD."skills") FROM "_State"; END;
CREATE TABLE "MeetingProgress" (
  "userId" TEXT NOT NULL,
  "meetingId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'LOCKED',
  "completedAt" TEXT,
  PRIMARY KEY ("userId", "meetingId"),
  CONSTRAINT "MeetingProgress_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "MeetingProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "MeetingProgress_meetingId_idx" ON "MeetingProgress" ("meetingId");
CREATE TRIGGER "MeetingProgress_catat_i" AFTER INSERT ON "MeetingProgress" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'MeetingProgress', json_array(NEW."userId", NEW."meetingId"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "MeetingProgress_catat_u" AFTER UPDATE ON "MeetingProgress" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."userId", OLD."meetingId") <> json_array(NEW."userId", NEW."meetingId"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'MeetingProgress', json_array(NEW."userId", NEW."meetingId"), 'U', json_object('userId', OLD."userId", 'meetingId', OLD."meetingId", 'status', OLD."status", 'completedAt', OLD."completedAt") FROM "_State"; END;
CREATE TRIGGER "MeetingProgress_catat_d" AFTER DELETE ON "MeetingProgress" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'MeetingProgress', json_array(OLD."userId", OLD."meetingId"), 'D', json_object('userId', OLD."userId", 'meetingId', OLD."meetingId", 'status', OLD."status", 'completedAt', OLD."completedAt") FROM "_State"; END;
CREATE TABLE "MeetingUnit" (
  "meetingId" TEXT NOT NULL,
  "unitId" TEXT NOT NULL,
  "isRequired" INTEGER NOT NULL DEFAULT true,
  PRIMARY KEY ("meetingId", "unitId"),
  CONSTRAINT "MeetingUnit_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "MeetingUnit_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "MeetingUnit_unitId_idx" ON "MeetingUnit" ("unitId");
CREATE TRIGGER "MeetingUnit_catat_i" AFTER INSERT ON "MeetingUnit" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'MeetingUnit', json_array(NEW."meetingId", NEW."unitId"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "MeetingUnit_catat_u" AFTER UPDATE ON "MeetingUnit" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."meetingId", OLD."unitId") <> json_array(NEW."meetingId", NEW."unitId"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'MeetingUnit', json_array(NEW."meetingId", NEW."unitId"), 'U', json_object('meetingId', OLD."meetingId", 'unitId', OLD."unitId", 'isRequired', OLD."isRequired") FROM "_State"; END;
CREATE TRIGGER "MeetingUnit_catat_d" AFTER DELETE ON "MeetingUnit" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'MeetingUnit', json_array(OLD."meetingId", OLD."unitId"), 'D', json_object('meetingId', OLD."meetingId", 'unitId', OLD."unitId", 'isRequired', OLD."isRequired") FROM "_State"; END;
CREATE TABLE "Notification" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "href" TEXT,
  "readAt" TEXT,
  "createdAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY ("id"),
  CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "Notification_userId_readAt_idx" ON "Notification" ("userId", "readAt");
CREATE TRIGGER "Notification_catat_i" AFTER INSERT ON "Notification" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Notification', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "Notification_catat_u" AFTER UPDATE ON "Notification" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Notification', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'userId', OLD."userId", 'title', OLD."title", 'body', OLD."body", 'href', OLD."href", 'readAt', OLD."readAt", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TRIGGER "Notification_catat_d" AFTER DELETE ON "Notification" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Notification', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'userId', OLD."userId", 'title', OLD."title", 'body', OLD."body", 'href', OLD."href", 'readAt', OLD."readAt", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TABLE "UnitVideo" (
  "id" TEXT NOT NULL,
  "unitId" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "url" TEXT,
  "durationSec" INTEGER NOT NULL,
  "maxSegmentSec" INTEGER NOT NULL DEFAULT 240,
  PRIMARY KEY ("id"),
  CONSTRAINT "UnitVideo_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "UnitVideo_unitId_key" ON "UnitVideo" ("unitId");
CREATE TRIGGER "UnitVideo_catat_i" AFTER INSERT ON "UnitVideo" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'UnitVideo', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "UnitVideo_catat_u" AFTER UPDATE ON "UnitVideo" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'UnitVideo', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'unitId', OLD."unitId", 'source', OLD."source", 'url', OLD."url", 'durationSec', OLD."durationSec", 'maxSegmentSec', OLD."maxSegmentSec") FROM "_State"; END;
CREATE TRIGGER "UnitVideo_catat_d" AFTER DELETE ON "UnitVideo" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'UnitVideo', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'unitId', OLD."unitId", 'source', OLD."source", 'url', OLD."url", 'durationSec', OLD."durationSec", 'maxSegmentSec', OLD."maxSegmentSec") FROM "_State"; END;
CREATE TABLE "VideoSegment" (
  "id" TEXT NOT NULL,
  "videoId" TEXT NOT NULL,
  "order" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "startSec" INTEGER NOT NULL,
  "endSec" INTEGER NOT NULL,
  "transcript" TEXT,
  PRIMARY KEY ("id"),
  CONSTRAINT "VideoSegment_range" CHECK ((("startSec" >= 0) AND ("endSec" > "startSec"))),
  CONSTRAINT "VideoSegment_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "UnitVideo"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "VideoSegment_videoId_order_key" ON "VideoSegment" ("videoId", "order");
CREATE TRIGGER "VideoSegment_catat_i" AFTER INSERT ON "VideoSegment" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'VideoSegment', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "VideoSegment_catat_u" AFTER UPDATE ON "VideoSegment" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'VideoSegment', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'videoId', OLD."videoId", 'order', OLD."order", 'title', OLD."title", 'startSec', OLD."startSec", 'endSec', OLD."endSec", 'transcript', OLD."transcript") FROM "_State"; END;
CREATE TRIGGER "VideoSegment_catat_d" AFTER DELETE ON "VideoSegment" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'VideoSegment', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'videoId', OLD."videoId", 'order', OLD."order", 'title', OLD."title", 'startSec', OLD."startSec", 'endSec', OLD."endSec", 'transcript', OLD."transcript") FROM "_State"; END;
CREATE TABLE "Question" (
  "id" TEXT NOT NULL,
  "videoId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "segmentId" TEXT,
  "prompt" TEXT NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "Question_segmentId_fkey" FOREIGN KEY ("segmentId") REFERENCES "VideoSegment"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "Question_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "UnitVideo"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "Question_segmentId_key" ON "Question" ("segmentId");
CREATE INDEX "Question_videoId_idx" ON "Question" ("videoId");
CREATE TRIGGER "Question_catat_i" AFTER INSERT ON "Question" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Question', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "Question_catat_u" AFTER UPDATE ON "Question" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Question', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'videoId', OLD."videoId", 'kind', OLD."kind", 'segmentId', OLD."segmentId", 'prompt', OLD."prompt") FROM "_State"; END;
CREATE TRIGGER "Question_catat_d" AFTER DELETE ON "Question" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Question', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'videoId', OLD."videoId", 'kind', OLD."kind", 'segmentId', OLD."segmentId", 'prompt', OLD."prompt") FROM "_State"; END;
CREATE TABLE "OpeningPlanItem" (
  "id" TEXT NOT NULL,
  "meetingId" TEXT NOT NULL,
  "order" INTEGER NOT NULL,
  "minutes" INTEGER NOT NULL DEFAULT 5,
  "questionId" TEXT,
  "forumPostId" TEXT,
  PRIMARY KEY ("id"),
  CONSTRAINT "OpeningPlanItem_one_source" CHECK (((("questionId" IS NOT NULL) + ("forumPostId" IS NOT NULL)) = 1)),
  CONSTRAINT "OpeningPlanItem_forumPostId_fkey" FOREIGN KEY ("forumPostId") REFERENCES "ForumPost"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "OpeningPlanItem_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "OpeningPlanItem_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "OpeningPlanItem_meetingId_order_key" ON "OpeningPlanItem" ("meetingId", "order");
CREATE TRIGGER "OpeningPlanItem_catat_i" AFTER INSERT ON "OpeningPlanItem" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'OpeningPlanItem', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "OpeningPlanItem_catat_u" AFTER UPDATE ON "OpeningPlanItem" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'OpeningPlanItem', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'meetingId', OLD."meetingId", 'order', OLD."order", 'minutes', OLD."minutes", 'questionId', OLD."questionId", 'forumPostId', OLD."forumPostId") FROM "_State"; END;
CREATE TRIGGER "OpeningPlanItem_catat_d" AFTER DELETE ON "OpeningPlanItem" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'OpeningPlanItem', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'meetingId', OLD."meetingId", 'order', OLD."order", 'minutes', OLD."minutes", 'questionId', OLD."questionId", 'forumPostId', OLD."forumPostId") FROM "_State"; END;
CREATE TABLE "PeerReviewPair" (
  "id" TEXT NOT NULL,
  "stageId" TEXT NOT NULL,
  "reviewerTeamId" TEXT NOT NULL,
  "targetTeamId" TEXT NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "PeerReviewPair_not_self" CHECK (("reviewerTeamId" <> "targetTeamId")),
  CONSTRAINT "PeerReviewPair_reviewerTeamId_fkey" FOREIGN KEY ("reviewerTeamId") REFERENCES "Team"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "PeerReviewPair_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "Stage"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "PeerReviewPair_targetTeamId_fkey" FOREIGN KEY ("targetTeamId") REFERENCES "Team"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "PeerReviewPair_stageId_reviewerTeamId_key" ON "PeerReviewPair" ("stageId", "reviewerTeamId");
CREATE UNIQUE INDEX "PeerReviewPair_stageId_targetTeamId_key" ON "PeerReviewPair" ("stageId", "targetTeamId");
CREATE TRIGGER "PeerReviewPair_catat_i" AFTER INSERT ON "PeerReviewPair" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'PeerReviewPair', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "PeerReviewPair_catat_u" AFTER UPDATE ON "PeerReviewPair" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'PeerReviewPair', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'stageId', OLD."stageId", 'reviewerTeamId', OLD."reviewerTeamId", 'targetTeamId', OLD."targetTeamId") FROM "_State"; END;
CREATE TRIGGER "PeerReviewPair_catat_d" AFTER DELETE ON "PeerReviewPair" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'PeerReviewPair', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'stageId', OLD."stageId", 'reviewerTeamId', OLD."reviewerTeamId", 'targetTeamId', OLD."targetTeamId") FROM "_State"; END;
CREATE TABLE "PeerReview" (
  "id" TEXT NOT NULL,
  "pairId" TEXT NOT NULL,
  "authorId" TEXT NOT NULL,
  "praise" TEXT NOT NULL,
  "suggestion" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY ("id"),
  CONSTRAINT "PeerReview_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "PeerReview_pairId_fkey" FOREIGN KEY ("pairId") REFERENCES "PeerReviewPair"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "PeerReview_pairId_authorId_key" ON "PeerReview" ("pairId", "authorId");
CREATE TRIGGER "PeerReview_catat_i" AFTER INSERT ON "PeerReview" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'PeerReview', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "PeerReview_catat_u" AFTER UPDATE ON "PeerReview" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'PeerReview', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'pairId', OLD."pairId", 'authorId', OLD."authorId", 'praise', OLD."praise", 'suggestion', OLD."suggestion", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TRIGGER "PeerReview_catat_d" AFTER DELETE ON "PeerReview" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'PeerReview', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'pairId', OLD."pairId", 'authorId', OLD."authorId", 'praise', OLD."praise", 'suggestion', OLD."suggestion", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TABLE "TeacherInvite" (
  "id" TEXT NOT NULL,
  "workId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "teacherName" TEXT NOT NULL,
  "email" TEXT,
  "school" TEXT,
  "invitedById" TEXT,
  "expiresAt" TEXT NOT NULL,
  "revokedAt" TEXT,
  "createdAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY ("id"),
  CONSTRAINT "TeacherInvite_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT "TeacherInvite_workId_fkey" FOREIGN KEY ("workId") REFERENCES "TeamStageWork"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "TeacherInvite_tokenHash_key" ON "TeacherInvite" ("tokenHash");
CREATE INDEX "TeacherInvite_workId_idx" ON "TeacherInvite" ("workId");
CREATE TRIGGER "TeacherInvite_catat_i" AFTER INSERT ON "TeacherInvite" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'TeacherInvite', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "TeacherInvite_catat_u" AFTER UPDATE ON "TeacherInvite" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'TeacherInvite', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'workId', OLD."workId", 'tokenHash', OLD."tokenHash", 'teacherName', OLD."teacherName", 'email', OLD."email", 'school', OLD."school", 'invitedById', OLD."invitedById", 'expiresAt', OLD."expiresAt", 'revokedAt', OLD."revokedAt", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TRIGGER "TeacherInvite_catat_d" AFTER DELETE ON "TeacherInvite" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'TeacherInvite', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'workId', OLD."workId", 'tokenHash', OLD."tokenHash", 'teacherName', OLD."teacherName", 'email', OLD."email", 'school', OLD."school", 'invitedById', OLD."invitedById", 'expiresAt', OLD."expiresAt", 'revokedAt', OLD."revokedAt", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TABLE "ProductValidation" (
  "id" TEXT NOT NULL,
  "workId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "inviteId" TEXT,
  "lecturerId" TEXT,
  "percent" REAL NOT NULL,
  "category" TEXT NOT NULL,
  "hasHazard" INTEGER NOT NULL DEFAULT false,
  "hazardNote" TEXT,
  "hazardResolvedAt" TEXT,
  "submittedAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY ("id"),
  CONSTRAINT "ProductValidation_inviteId_fkey" FOREIGN KEY ("inviteId") REFERENCES "TeacherInvite"(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT "ProductValidation_lecturerId_fkey" FOREIGN KEY ("lecturerId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT "ProductValidation_workId_fkey" FOREIGN KEY ("workId") REFERENCES "TeamStageWork"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "ProductValidation_inviteId_key" ON "ProductValidation" ("inviteId");
CREATE INDEX "ProductValidation_workId_kind_idx" ON "ProductValidation" ("workId", kind);
CREATE TRIGGER "ProductValidation_catat_i" AFTER INSERT ON "ProductValidation" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ProductValidation', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "ProductValidation_catat_u" AFTER UPDATE ON "ProductValidation" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ProductValidation', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'workId', OLD."workId", 'kind', OLD."kind", 'inviteId', OLD."inviteId", 'lecturerId', OLD."lecturerId", 'percent', OLD."percent", 'category', OLD."category", 'hasHazard', OLD."hasHazard", 'hazardNote', OLD."hazardNote", 'hazardResolvedAt', OLD."hazardResolvedAt", 'submittedAt', OLD."submittedAt") FROM "_State"; END;
CREATE TRIGGER "ProductValidation_catat_d" AFTER DELETE ON "ProductValidation" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ProductValidation', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'workId', OLD."workId", 'kind', OLD."kind", 'inviteId', OLD."inviteId", 'lecturerId', OLD."lecturerId", 'percent', OLD."percent", 'category', OLD."category", 'hasHazard', OLD."hasHazard", 'hazardNote', OLD."hazardNote", 'hazardResolvedAt', OLD."hazardResolvedAt", 'submittedAt', OLD."submittedAt") FROM "_State"; END;
CREATE TABLE "ValidationAspect" (
  "id" TEXT NOT NULL,
  "order" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ValidationAspect_order_key" ON "ValidationAspect" ("order");
CREATE TRIGGER "ValidationAspect_catat_i" AFTER INSERT ON "ValidationAspect" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ValidationAspect', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "ValidationAspect_catat_u" AFTER UPDATE ON "ValidationAspect" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ValidationAspect', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'order', OLD."order", 'name', OLD."name", 'description', OLD."description") FROM "_State"; END;
CREATE TRIGGER "ValidationAspect_catat_d" AFTER DELETE ON "ValidationAspect" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ValidationAspect', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'order', OLD."order", 'name', OLD."name", 'description', OLD."description") FROM "_State"; END;
CREATE TABLE "ProductValidationScore" (
  "validationId" TEXT NOT NULL,
  "aspectId" TEXT NOT NULL,
  "score" INTEGER NOT NULL,
  "suggestion" TEXT,
  PRIMARY KEY ("validationId", "aspectId"),
  CONSTRAINT "ProductValidationScore_score_range" CHECK (((score >= 1) AND (score <= 4))),
  CONSTRAINT "ProductValidationScore_aspectId_fkey" FOREIGN KEY ("aspectId") REFERENCES "ValidationAspect"(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT "ProductValidationScore_validationId_fkey" FOREIGN KEY ("validationId") REFERENCES "ProductValidation"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE TRIGGER "ProductValidationScore_catat_i" AFTER INSERT ON "ProductValidationScore" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ProductValidationScore', json_array(NEW."validationId", NEW."aspectId"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "ProductValidationScore_catat_u" AFTER UPDATE ON "ProductValidationScore" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."validationId", OLD."aspectId") <> json_array(NEW."validationId", NEW."aspectId"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ProductValidationScore', json_array(NEW."validationId", NEW."aspectId"), 'U', json_object('validationId', OLD."validationId", 'aspectId', OLD."aspectId", 'score', OLD."score", 'suggestion', OLD."suggestion") FROM "_State"; END;
CREATE TRIGGER "ProductValidationScore_catat_d" AFTER DELETE ON "ProductValidationScore" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ProductValidationScore', json_array(OLD."validationId", OLD."aspectId"), 'D', json_object('validationId', OLD."validationId", 'aspectId', OLD."aspectId", 'score', OLD."score", 'suggestion', OLD."suggestion") FROM "_State"; END;
CREATE TABLE "QuestionOption" (
  "id" TEXT NOT NULL,
  "questionId" TEXT NOT NULL,
  "order" INTEGER NOT NULL,
  "label" TEXT NOT NULL,
  "isCorrect" INTEGER NOT NULL,
  "feedback" TEXT NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "QuestionOption_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "QuestionOption_questionId_order_key" ON "QuestionOption" ("questionId", "order");
CREATE TRIGGER "QuestionOption_catat_i" AFTER INSERT ON "QuestionOption" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'QuestionOption', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "QuestionOption_catat_u" AFTER UPDATE ON "QuestionOption" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'QuestionOption', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'questionId', OLD."questionId", 'order', OLD."order", 'label', OLD."label", 'isCorrect', OLD."isCorrect", 'feedback', OLD."feedback") FROM "_State"; END;
CREATE TRIGGER "QuestionOption_catat_d" AFTER DELETE ON "QuestionOption" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'QuestionOption', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'questionId', OLD."questionId", 'order', OLD."order", 'label', OLD."label", 'isCorrect', OLD."isCorrect", 'feedback', OLD."feedback") FROM "_State"; END;
CREATE TABLE "QuestionProgress" (
  "userId" TEXT NOT NULL,
  "questionId" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "resolvedAt" TEXT,
  PRIMARY KEY ("userId", "questionId"),
  CONSTRAINT "QuestionProgress_max_three" CHECK (((attempts >= 0) AND (attempts <= 3))),
  CONSTRAINT "QuestionProgress_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "QuestionProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "QuestionProgress_questionId_status_idx" ON "QuestionProgress" ("questionId", status);
CREATE TRIGGER "QuestionProgress_catat_i" AFTER INSERT ON "QuestionProgress" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'QuestionProgress', json_array(NEW."userId", NEW."questionId"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "QuestionProgress_catat_u" AFTER UPDATE ON "QuestionProgress" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."userId", OLD."questionId") <> json_array(NEW."userId", NEW."questionId"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'QuestionProgress', json_array(NEW."userId", NEW."questionId"), 'U', json_object('userId', OLD."userId", 'questionId', OLD."questionId", 'attempts', OLD."attempts", 'status', OLD."status", 'resolvedAt', OLD."resolvedAt") FROM "_State"; END;
CREATE TRIGGER "QuestionProgress_catat_d" AFTER DELETE ON "QuestionProgress" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'QuestionProgress', json_array(OLD."userId", OLD."questionId"), 'D', json_object('userId', OLD."userId", 'questionId', OLD."questionId", 'attempts', OLD."attempts", 'status', OLD."status", 'resolvedAt', OLD."resolvedAt") FROM "_State"; END;
CREATE TABLE "QuizAttempt" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "questionId" TEXT NOT NULL,
  "optionId" TEXT NOT NULL,
  "attemptNo" INTEGER NOT NULL,
  "isCorrect" INTEGER NOT NULL,
  "createdAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY ("id"),
  CONSTRAINT "QuizAttempt_max_three" CHECK ((("attemptNo" >= 1) AND ("attemptNo" <= 3))),
  CONSTRAINT "QuizAttempt_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "QuestionOption"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "QuizAttempt_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "QuizAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "QuizAttempt_questionId_idx" ON "QuizAttempt" ("questionId");
CREATE UNIQUE INDEX "QuizAttempt_userId_questionId_attemptNo_key" ON "QuizAttempt" ("userId", "questionId", "attemptNo");
CREATE TRIGGER "QuizAttempt_catat_i" AFTER INSERT ON "QuizAttempt" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'QuizAttempt', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "QuizAttempt_catat_u" AFTER UPDATE ON "QuizAttempt" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'QuizAttempt', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'userId', OLD."userId", 'questionId', OLD."questionId", 'optionId', OLD."optionId", 'attemptNo', OLD."attemptNo", 'isCorrect', OLD."isCorrect", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TRIGGER "QuizAttempt_catat_d" AFTER DELETE ON "QuizAttempt" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'QuizAttempt', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'userId', OLD."userId", 'questionId', OLD."questionId", 'optionId', OLD."optionId", 'attemptNo', OLD."attemptNo", 'isCorrect', OLD."isCorrect", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TABLE "Reading" (
  "id" TEXT NOT NULL,
  "unitId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "discussionQuestion" TEXT,
  "references" TEXT,
  PRIMARY KEY ("id"),
  CONSTRAINT "Reading_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "Reading_unitId_idx" ON "Reading" ("unitId");
CREATE TRIGGER "Reading_catat_i" AFTER INSERT ON "Reading" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Reading', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "Reading_catat_u" AFTER UPDATE ON "Reading" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Reading', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'unitId', OLD."unitId", 'title', OLD."title", 'body', OLD."body", 'discussionQuestion', OLD."discussionQuestion", 'references', OLD."references") FROM "_State"; END;
CREATE TRIGGER "Reading_catat_d" AFTER DELETE ON "Reading" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Reading', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'unitId', OLD."unitId", 'title', OLD."title", 'body', OLD."body", 'discussionQuestion', OLD."discussionQuestion", 'references', OLD."references") FROM "_State"; END;
CREATE TABLE "ReadingMark" (
  "userId" TEXT NOT NULL,
  "readingId" TEXT NOT NULL,
  "readAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY ("userId", "readingId"),
  CONSTRAINT "ReadingMark_readingId_fkey" FOREIGN KEY ("readingId") REFERENCES "Reading"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "ReadingMark_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "ReadingMark_readingId_idx" ON "ReadingMark" ("readingId");
CREATE TRIGGER "ReadingMark_catat_i" AFTER INSERT ON "ReadingMark" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ReadingMark', json_array(NEW."userId", NEW."readingId"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "ReadingMark_catat_u" AFTER UPDATE ON "ReadingMark" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."userId", OLD."readingId") <> json_array(NEW."userId", NEW."readingId"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ReadingMark', json_array(NEW."userId", NEW."readingId"), 'U', json_object('userId', OLD."userId", 'readingId', OLD."readingId", 'readAt', OLD."readAt") FROM "_State"; END;
CREATE TRIGGER "ReadingMark_catat_d" AFTER DELETE ON "ReadingMark" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ReadingMark', json_array(OLD."userId", OLD."readingId"), 'D', json_object('userId', OLD."userId", 'readingId', OLD."readingId", 'readAt', OLD."readAt") FROM "_State"; END;
CREATE TABLE "ReminderJob" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "meetingId" TEXT NOT NULL,
  "origin" TEXT NOT NULL,
  "dedupeKey" TEXT NOT NULL,
  "scheduledFor" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "tries" INTEGER NOT NULL DEFAULT 0,
  "lastError" TEXT,
  "sentAt" TEXT,
  PRIMARY KEY ("id"),
  CONSTRAINT "ReminderJob_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "ReminderJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "ReminderJob_dedupeKey_key" ON "ReminderJob" ("dedupeKey");
CREATE INDEX "ReminderJob_status_scheduledFor_idx" ON "ReminderJob" (status, "scheduledFor");
CREATE TRIGGER "ReminderJob_catat_i" AFTER INSERT ON "ReminderJob" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ReminderJob', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "ReminderJob_catat_u" AFTER UPDATE ON "ReminderJob" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ReminderJob', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'userId', OLD."userId", 'meetingId', OLD."meetingId", 'origin', OLD."origin", 'dedupeKey', OLD."dedupeKey", 'scheduledFor', OLD."scheduledFor", 'message', OLD."message", 'status', OLD."status", 'tries', OLD."tries", 'lastError', OLD."lastError", 'sentAt', OLD."sentAt") FROM "_State"; END;
CREATE TRIGGER "ReminderJob_catat_d" AFTER DELETE ON "ReminderJob" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ReminderJob', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'userId', OLD."userId", 'meetingId', OLD."meetingId", 'origin', OLD."origin", 'dedupeKey', OLD."dedupeKey", 'scheduledFor', OLD."scheduledFor", 'message', OLD."message", 'status', OLD."status", 'tries', OLD."tries", 'lastError', OLD."lastError", 'sentAt', OLD."sentAt") FROM "_State"; END;
CREATE TABLE "RevisionEntry" (
  "id" TEXT NOT NULL,
  "workId" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "feedback" TEXT NOT NULL,
  "decision" TEXT,
  "reason" TEXT,
  "createdAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY ("id"),
  CONSTRAINT "RevisionEntry_workId_fkey" FOREIGN KEY ("workId") REFERENCES "TeamStageWork"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "RevisionEntry_workId_idx" ON "RevisionEntry" ("workId");
CREATE TRIGGER "RevisionEntry_catat_i" AFTER INSERT ON "RevisionEntry" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'RevisionEntry', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "RevisionEntry_catat_u" AFTER UPDATE ON "RevisionEntry" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'RevisionEntry', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'workId', OLD."workId", 'source', OLD."source", 'feedback', OLD."feedback", 'decision', OLD."decision", 'reason', OLD."reason", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TRIGGER "RevisionEntry_catat_d" AFTER DELETE ON "RevisionEntry" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'RevisionEntry', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'workId', OLD."workId", 'source', OLD."source", 'feedback', OLD."feedback", 'decision', OLD."decision", 'reason', OLD."reason", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TABLE "SegmentWatch" (
  "userId" TEXT NOT NULL,
  "segmentId" TEXT NOT NULL,
  "maxWatchedSec" INTEGER NOT NULL DEFAULT 0,
  "completedAt" TEXT,
  PRIMARY KEY ("userId", "segmentId"),
  CONSTRAINT "SegmentWatch_segmentId_fkey" FOREIGN KEY ("segmentId") REFERENCES "VideoSegment"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "SegmentWatch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "SegmentWatch_segmentId_idx" ON "SegmentWatch" ("segmentId");
CREATE TRIGGER "SegmentWatch_catat_i" AFTER INSERT ON "SegmentWatch" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SegmentWatch', json_array(NEW."userId", NEW."segmentId"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "SegmentWatch_catat_u" AFTER UPDATE ON "SegmentWatch" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."userId", OLD."segmentId") <> json_array(NEW."userId", NEW."segmentId"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SegmentWatch', json_array(NEW."userId", NEW."segmentId"), 'U', json_object('userId', OLD."userId", 'segmentId', OLD."segmentId", 'maxWatchedSec', OLD."maxWatchedSec", 'completedAt', OLD."completedAt") FROM "_State"; END;
CREATE TRIGGER "SegmentWatch_catat_d" AFTER DELETE ON "SegmentWatch" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SegmentWatch', json_array(OLD."userId", OLD."segmentId"), 'D', json_object('userId', OLD."userId", 'segmentId', OLD."segmentId", 'maxWatchedSec', OLD."maxWatchedSec", 'completedAt', OLD."completedAt") FROM "_State"; END;
CREATE TABLE "ServiceSetting" (
  "key" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  PRIMARY KEY ("key")
);
CREATE TRIGGER "ServiceSetting_catat_i" AFTER INSERT ON "ServiceSetting" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ServiceSetting', json_array(NEW."key"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "ServiceSetting_catat_u" AFTER UPDATE ON "ServiceSetting" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."key") <> json_array(NEW."key"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ServiceSetting', json_array(NEW."key"), 'U', json_object('key', OLD."key", 'value', OLD."value", 'updatedAt', OLD."updatedAt") FROM "_State"; END;
CREATE TRIGGER "ServiceSetting_catat_d" AFTER DELETE ON "ServiceSetting" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ServiceSetting', json_array(OLD."key"), 'D', json_object('key', OLD."key", 'value', OLD."value", 'updatedAt', OLD."updatedAt") FROM "_State"; END;
CREATE TABLE "ServiceSettingLog" (
  "id" TEXT NOT NULL,
  "actor" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "keys" TEXT,
  "createdAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY ("id")
);
CREATE INDEX "ServiceSettingLog_createdAt_idx" ON "ServiceSettingLog" ("createdAt");
CREATE TRIGGER "ServiceSettingLog_catat_i" AFTER INSERT ON "ServiceSettingLog" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ServiceSettingLog', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "ServiceSettingLog_catat_u" AFTER UPDATE ON "ServiceSettingLog" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ServiceSettingLog', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'actor', OLD."actor", 'action', OLD."action", 'keys', OLD."keys", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TRIGGER "ServiceSettingLog_catat_d" AFTER DELETE ON "ServiceSettingLog" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'ServiceSettingLog', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'actor', OLD."actor", 'action', OLD."action", 'keys', OLD."keys", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TABLE "Session" (
  "sessionToken" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "expires" TEXT NOT NULL,
  PRIMARY KEY ("sessionToken"),
  CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "Session_userId_idx" ON "Session" ("userId");
CREATE TRIGGER "Session_catat_i" AFTER INSERT ON "Session" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Session', json_array(NEW."sessionToken"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "Session_catat_u" AFTER UPDATE ON "Session" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."sessionToken") <> json_array(NEW."sessionToken"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Session', json_array(NEW."sessionToken"), 'U', json_object('sessionToken', OLD."sessionToken", 'userId', OLD."userId", 'expires', OLD."expires") FROM "_State"; END;
CREATE TRIGGER "Session_catat_d" AFTER DELETE ON "Session" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Session', json_array(OLD."sessionToken"), 'D', json_object('sessionToken', OLD."sessionToken", 'userId', OLD."userId", 'expires', OLD."expires") FROM "_State"; END;
CREATE TABLE "SkillIndicator" (
  "id" TEXT NOT NULL,
  "skillKey" TEXT NOT NULL,
  "order" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "SkillIndicator_skillKey_fkey" FOREIGN KEY ("skillKey") REFERENCES "Skill"(key) ON UPDATE CASCADE ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "SkillIndicator_skillKey_order_key" ON "SkillIndicator" ("skillKey", "order");
CREATE TRIGGER "SkillIndicator_catat_i" AFTER INSERT ON "SkillIndicator" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SkillIndicator', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "SkillIndicator_catat_u" AFTER UPDATE ON "SkillIndicator" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SkillIndicator', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'skillKey', OLD."skillKey", 'order', OLD."order", 'name', OLD."name", 'description', OLD."description") FROM "_State"; END;
CREATE TRIGGER "SkillIndicator_catat_d" AFTER DELETE ON "SkillIndicator" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SkillIndicator', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'skillKey', OLD."skillKey", 'order', OLD."order", 'name', OLD."name", 'description', OLD."description") FROM "_State"; END;
CREATE TABLE "SkillLevel" (
  "skillKey" TEXT NOT NULL,
  "score" INTEGER NOT NULL,
  "label" TEXT NOT NULL,
  "descriptor" TEXT NOT NULL,
  PRIMARY KEY ("skillKey", "score"),
  CONSTRAINT "SkillLevel_skillKey_fkey" FOREIGN KEY ("skillKey") REFERENCES "Skill"(key) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE TRIGGER "SkillLevel_catat_i" AFTER INSERT ON "SkillLevel" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SkillLevel', json_array(NEW."skillKey", NEW."score"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "SkillLevel_catat_u" AFTER UPDATE ON "SkillLevel" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."skillKey", OLD."score") <> json_array(NEW."skillKey", NEW."score"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SkillLevel', json_array(NEW."skillKey", NEW."score"), 'U', json_object('skillKey', OLD."skillKey", 'score', OLD."score", 'label', OLD."label", 'descriptor', OLD."descriptor") FROM "_State"; END;
CREATE TRIGGER "SkillLevel_catat_d" AFTER DELETE ON "SkillLevel" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SkillLevel', json_array(OLD."skillKey", OLD."score"), 'D', json_object('skillKey', OLD."skillKey", 'score', OLD."score", 'label', OLD."label", 'descriptor', OLD."descriptor") FROM "_State"; END;
CREATE TABLE "SkillScore" (
  "id" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "stageId" TEXT NOT NULL,
  "indicatorId" TEXT NOT NULL,
  "assessorId" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "score" INTEGER NOT NULL,
  "createdAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updatedAt" TEXT NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "SkillScore_score_range" CHECK (((score >= 1) AND (score <= 4))),
  CONSTRAINT "SkillScore_source_assessor" CHECK (((source = 'SELF') = ("assessorId" = "studentId"))),
  CONSTRAINT "SkillScore_assessorId_fkey" FOREIGN KEY ("assessorId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "SkillScore_indicatorId_fkey" FOREIGN KEY ("indicatorId") REFERENCES "SkillIndicator"(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT "SkillScore_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "Stage"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "SkillScore_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "SkillScore_assessorId_idx" ON "SkillScore" ("assessorId");
CREATE INDEX "SkillScore_stageId_studentId_idx" ON "SkillScore" ("stageId", "studentId");
CREATE UNIQUE INDEX "SkillScore_studentId_stageId_indicatorId_assessorId_source_key" ON "SkillScore" ("studentId", "stageId", "indicatorId", "assessorId", source);
CREATE TRIGGER "SkillScore_catat_i" AFTER INSERT ON "SkillScore" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SkillScore', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "SkillScore_catat_u" AFTER UPDATE ON "SkillScore" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SkillScore', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'studentId', OLD."studentId", 'stageId', OLD."stageId", 'indicatorId', OLD."indicatorId", 'assessorId', OLD."assessorId", 'source', OLD."source", 'score', OLD."score", 'createdAt', OLD."createdAt", 'updatedAt', OLD."updatedAt") FROM "_State"; END;
CREATE TRIGGER "SkillScore_catat_d" AFTER DELETE ON "SkillScore" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SkillScore', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'studentId', OLD."studentId", 'stageId', OLD."stageId", 'indicatorId', OLD."indicatorId", 'assessorId', OLD."assessorId", 'source', OLD."source", 'score', OLD."score", 'createdAt', OLD."createdAt", 'updatedAt', OLD."updatedAt") FROM "_State"; END;
CREATE TABLE "SkillStageFocus" (
  "skillKey" TEXT NOT NULL,
  "stageNumber" INTEGER NOT NULL,
  "performance" TEXT NOT NULL,
  "evidence" TEXT NOT NULL,
  PRIMARY KEY ("skillKey", "stageNumber"),
  CONSTRAINT "SkillStageFocus_skillKey_fkey" FOREIGN KEY ("skillKey") REFERENCES "Skill"(key) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE TRIGGER "SkillStageFocus_catat_i" AFTER INSERT ON "SkillStageFocus" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SkillStageFocus', json_array(NEW."skillKey", NEW."stageNumber"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "SkillStageFocus_catat_u" AFTER UPDATE ON "SkillStageFocus" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."skillKey", OLD."stageNumber") <> json_array(NEW."skillKey", NEW."stageNumber"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SkillStageFocus', json_array(NEW."skillKey", NEW."stageNumber"), 'U', json_object('skillKey', OLD."skillKey", 'stageNumber', OLD."stageNumber", 'performance', OLD."performance", 'evidence', OLD."evidence") FROM "_State"; END;
CREATE TRIGGER "SkillStageFocus_catat_d" AFTER DELETE ON "SkillStageFocus" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SkillStageFocus', json_array(OLD."skillKey", OLD."stageNumber"), 'D', json_object('skillKey', OLD."skillKey", 'stageNumber', OLD."stageNumber", 'performance', OLD."performance", 'evidence', OLD."evidence") FROM "_State"; END;
CREATE TABLE "SkillStageResult" (
  "studentId" TEXT NOT NULL,
  "stageId" TEXT NOT NULL,
  "skillKey" TEXT NOT NULL,
  "lecturerAvg" REAL,
  "peerAvg" REAL,
  "selfAvg" REAL,
  "finalScore" REAL,
  "peerCount" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'WAITING_LECTURER',
  "metTarget" INTEGER,
  "finalizedById" TEXT,
  "finalizedAt" TEXT,
  "updatedAt" TEXT NOT NULL,
  PRIMARY KEY ("studentId", "stageId", "skillKey"),
  CONSTRAINT "SkillStageResult_finalizedById_fkey" FOREIGN KEY ("finalizedById") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT "SkillStageResult_skillKey_fkey" FOREIGN KEY ("skillKey") REFERENCES "Skill"(key) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT "SkillStageResult_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "Stage"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "SkillStageResult_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "SkillStageResult_stageId_metTarget_idx" ON "SkillStageResult" ("stageId", "metTarget");
CREATE TRIGGER "SkillStageResult_catat_i" AFTER INSERT ON "SkillStageResult" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SkillStageResult', json_array(NEW."studentId", NEW."stageId", NEW."skillKey"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "SkillStageResult_catat_u" AFTER UPDATE ON "SkillStageResult" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."studentId", OLD."stageId", OLD."skillKey") <> json_array(NEW."studentId", NEW."stageId", NEW."skillKey"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SkillStageResult', json_array(NEW."studentId", NEW."stageId", NEW."skillKey"), 'U', json_object('studentId', OLD."studentId", 'stageId', OLD."stageId", 'skillKey', OLD."skillKey", 'lecturerAvg', OLD."lecturerAvg", 'peerAvg', OLD."peerAvg", 'selfAvg', OLD."selfAvg", 'finalScore', OLD."finalScore", 'peerCount', OLD."peerCount", 'status', OLD."status", 'metTarget', OLD."metTarget", 'finalizedById', OLD."finalizedById", 'finalizedAt', OLD."finalizedAt", 'updatedAt', OLD."updatedAt") FROM "_State"; END;
CREATE TRIGGER "SkillStageResult_catat_d" AFTER DELETE ON "SkillStageResult" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SkillStageResult', json_array(OLD."studentId", OLD."stageId", OLD."skillKey"), 'D', json_object('studentId', OLD."studentId", 'stageId', OLD."stageId", 'skillKey', OLD."skillKey", 'lecturerAvg', OLD."lecturerAvg", 'peerAvg', OLD."peerAvg", 'selfAvg', OLD."selfAvg", 'finalScore', OLD."finalScore", 'peerCount', OLD."peerCount", 'status', OLD."status", 'metTarget', OLD."metTarget", 'finalizedById', OLD."finalizedById", 'finalizedAt', OLD."finalizedAt", 'updatedAt', OLD."updatedAt") FROM "_State"; END;
CREATE TABLE "StageEvaluation" (
  "id" TEXT NOT NULL,
  "workId" TEXT NOT NULL,
  "round" INTEGER NOT NULL,
  "evaluatorId" TEXT,
  "percent" INTEGER NOT NULL,
  "hasScoreOne" INTEGER NOT NULL,
  "passed" INTEGER NOT NULL,
  "note" TEXT,
  "decidedAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY ("id"),
  CONSTRAINT "StageEvaluation_evaluatorId_fkey" FOREIGN KEY ("evaluatorId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT "StageEvaluation_workId_fkey" FOREIGN KEY ("workId") REFERENCES "TeamStageWork"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "StageEvaluation_workId_round_key" ON "StageEvaluation" ("workId", round);
CREATE TRIGGER "StageEvaluation_catat_i" AFTER INSERT ON "StageEvaluation" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'StageEvaluation', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "StageEvaluation_catat_u" AFTER UPDATE ON "StageEvaluation" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'StageEvaluation', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'workId', OLD."workId", 'round', OLD."round", 'evaluatorId', OLD."evaluatorId", 'percent', OLD."percent", 'hasScoreOne', OLD."hasScoreOne", 'passed', OLD."passed", 'note', OLD."note", 'decidedAt', OLD."decidedAt") FROM "_State"; END;
CREATE TRIGGER "StageEvaluation_catat_d" AFTER DELETE ON "StageEvaluation" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'StageEvaluation', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'workId', OLD."workId", 'round', OLD."round", 'evaluatorId', OLD."evaluatorId", 'percent', OLD."percent", 'hasScoreOne', OLD."hasScoreOne", 'passed', OLD."passed", 'note', OLD."note", 'decidedAt', OLD."decidedAt") FROM "_State"; END;
CREATE TABLE "StageIndicator" (
  "id" TEXT NOT NULL,
  "stageNumber" INTEGER NOT NULL,
  "order" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "evidence" TEXT NOT NULL,
  "criterion" TEXT NOT NULL,
  "assessor" TEXT NOT NULL,
  PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StageIndicator_stageNumber_order_key" ON "StageIndicator" ("stageNumber", "order");
CREATE TRIGGER "StageIndicator_catat_i" AFTER INSERT ON "StageIndicator" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'StageIndicator', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "StageIndicator_catat_u" AFTER UPDATE ON "StageIndicator" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'StageIndicator', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'stageNumber', OLD."stageNumber", 'order', OLD."order", 'name', OLD."name", 'evidence', OLD."evidence", 'criterion', OLD."criterion", 'assessor', OLD."assessor") FROM "_State"; END;
CREATE TRIGGER "StageIndicator_catat_d" AFTER DELETE ON "StageIndicator" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'StageIndicator', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'stageNumber', OLD."stageNumber", 'order', OLD."order", 'name', OLD."name", 'evidence', OLD."evidence", 'criterion', OLD."criterion", 'assessor', OLD."assessor") FROM "_State"; END;
CREATE TABLE "StageEvaluationScore" (
  "evaluationId" TEXT NOT NULL,
  "indicatorId" TEXT NOT NULL,
  "score" INTEGER NOT NULL,
  PRIMARY KEY ("evaluationId", "indicatorId"),
  CONSTRAINT "StageEvaluationScore_score_range" CHECK (((score >= 1) AND (score <= 4))),
  CONSTRAINT "StageEvaluationScore_evaluationId_fkey" FOREIGN KEY ("evaluationId") REFERENCES "StageEvaluation"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "StageEvaluationScore_indicatorId_fkey" FOREIGN KEY ("indicatorId") REFERENCES "StageIndicator"(id) ON UPDATE CASCADE ON DELETE RESTRICT
);
CREATE TRIGGER "StageEvaluationScore_catat_i" AFTER INSERT ON "StageEvaluationScore" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'StageEvaluationScore', json_array(NEW."evaluationId", NEW."indicatorId"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "StageEvaluationScore_catat_u" AFTER UPDATE ON "StageEvaluationScore" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."evaluationId", OLD."indicatorId") <> json_array(NEW."evaluationId", NEW."indicatorId"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'StageEvaluationScore', json_array(NEW."evaluationId", NEW."indicatorId"), 'U', json_object('evaluationId', OLD."evaluationId", 'indicatorId', OLD."indicatorId", 'score', OLD."score") FROM "_State"; END;
CREATE TRIGGER "StageEvaluationScore_catat_d" AFTER DELETE ON "StageEvaluationScore" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'StageEvaluationScore', json_array(OLD."evaluationId", OLD."indicatorId"), 'D', json_object('evaluationId', OLD."evaluationId", 'indicatorId', OLD."indicatorId", 'score', OLD."score") FROM "_State"; END;
CREATE TABLE "Story" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "institution" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "context" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "attachmentKey" TEXT,
  "attachmentName" TEXT,
  "attachmentSize" INTEGER,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "moderationNote" TEXT,
  "moderatedById" TEXT,
  "moderatedAt" TEXT,
  "isDemoSandbox" INTEGER NOT NULL DEFAULT false,
  "createdAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY ("id"),
  CONSTRAINT "Story_moderatedById_fkey" FOREIGN KEY ("moderatedById") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL
);
CREATE INDEX "Story_status_isDemoSandbox_createdAt_idx" ON "Story" (status, "isDemoSandbox", "createdAt");
CREATE TRIGGER "Story_catat_i" AFTER INSERT ON "Story" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Story', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "Story_catat_u" AFTER UPDATE ON "Story" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Story', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'name', OLD."name", 'institution', OLD."institution", 'email', OLD."email", 'role', OLD."role", 'context', OLD."context", 'body', OLD."body", 'attachmentKey', OLD."attachmentKey", 'attachmentName', OLD."attachmentName", 'attachmentSize', OLD."attachmentSize", 'status', OLD."status", 'moderationNote', OLD."moderationNote", 'moderatedById', OLD."moderatedById", 'moderatedAt', OLD."moderatedAt", 'isDemoSandbox', OLD."isDemoSandbox", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TRIGGER "Story_catat_d" AFTER DELETE ON "Story" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'Story', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'name', OLD."name", 'institution', OLD."institution", 'email', OLD."email", 'role', OLD."role", 'context', OLD."context", 'body', OLD."body", 'attachmentKey', OLD."attachmentKey", 'attachmentName', OLD."attachmentName", 'attachmentSize', OLD."attachmentSize", 'status', OLD."status", 'moderationNote', OLD."moderationNote", 'moderatedById', OLD."moderatedById", 'moderatedAt', OLD."moderatedAt", 'isDemoSandbox', OLD."isDemoSandbox", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TABLE "SyntaxPhase" (
  "number" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "moment" TEXT NOT NULL,
  "duration" TEXT NOT NULL,
  "lecturerRole" TEXT NOT NULL,
  "studentRole" TEXT NOT NULL,
  "technology" TEXT NOT NULL,
  "skills" TEXT,
  PRIMARY KEY ("number")
);
CREATE TRIGGER "SyntaxPhase_catat_i" AFTER INSERT ON "SyntaxPhase" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SyntaxPhase', json_array(NEW."number"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "SyntaxPhase_catat_u" AFTER UPDATE ON "SyntaxPhase" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."number") <> json_array(NEW."number"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SyntaxPhase', json_array(NEW."number"), 'U', json_object('number', OLD."number", 'name', OLD."name", 'moment', OLD."moment", 'duration', OLD."duration", 'lecturerRole', OLD."lecturerRole", 'studentRole', OLD."studentRole", 'technology', OLD."technology", 'skills', OLD."skills") FROM "_State"; END;
CREATE TRIGGER "SyntaxPhase_catat_d" AFTER DELETE ON "SyntaxPhase" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'SyntaxPhase', json_array(OLD."number"), 'D', json_object('number', OLD."number", 'name', OLD."name", 'moment', OLD."moment", 'duration', OLD."duration", 'lecturerRole', OLD."lecturerRole", 'studentRole', OLD."studentRole", 'technology', OLD."technology", 'skills', OLD."skills") FROM "_State"; END;
CREATE TABLE "TeamMembership" (
  "id" TEXT NOT NULL,
  "teamId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "duty" TEXT,
  "joinedAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "leftAt" TEXT,
  "movedById" TEXT,
  "moveNote" TEXT,
  PRIMARY KEY ("id"),
  CONSTRAINT "TeamMembership_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "TeamMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "TeamMembership_active_unique" ON "TeamMembership" ("teamId", "userId") WHERE ("leftAt" IS NULL);
CREATE INDEX "TeamMembership_teamId_leftAt_idx" ON "TeamMembership" ("teamId", "leftAt");
CREATE INDEX "TeamMembership_userId_leftAt_idx" ON "TeamMembership" ("userId", "leftAt");
CREATE TRIGGER "TeamMembership_catat_i" AFTER INSERT ON "TeamMembership" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'TeamMembership', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "TeamMembership_catat_u" AFTER UPDATE ON "TeamMembership" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'TeamMembership', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'teamId', OLD."teamId", 'userId', OLD."userId", 'duty', OLD."duty", 'joinedAt', OLD."joinedAt", 'leftAt', OLD."leftAt", 'movedById', OLD."movedById", 'moveNote', OLD."moveNote") FROM "_State"; END;
CREATE TRIGGER "TeamMembership_catat_d" AFTER DELETE ON "TeamMembership" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'TeamMembership', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'teamId', OLD."teamId", 'userId', OLD."userId", 'duty', OLD."duty", 'joinedAt', OLD."joinedAt", 'leftAt', OLD."leftAt", 'movedById', OLD."movedById", 'moveNote', OLD."moveNote") FROM "_State"; END;
CREATE TABLE "TeamTask" (
  "id" TEXT NOT NULL,
  "teamId" TEXT NOT NULL,
  "stageId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "assigneeId" TEXT,
  "doneAt" TEXT,
  PRIMARY KEY ("id"),
  CONSTRAINT "TeamTask_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT "TeamTask_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "Stage"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "TeamTask_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "TeamTask_teamId_stageId_idx" ON "TeamTask" ("teamId", "stageId");
CREATE TRIGGER "TeamTask_catat_i" AFTER INSERT ON "TeamTask" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'TeamTask', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "TeamTask_catat_u" AFTER UPDATE ON "TeamTask" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'TeamTask', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'teamId', OLD."teamId", 'stageId', OLD."stageId", 'title', OLD."title", 'assigneeId', OLD."assigneeId", 'doneAt', OLD."doneAt") FROM "_State"; END;
CREATE TRIGGER "TeamTask_catat_d" AFTER DELETE ON "TeamTask" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'TeamTask', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'teamId', OLD."teamId", 'stageId', OLD."stageId", 'title', OLD."title", 'assigneeId', OLD."assigneeId", 'doneAt', OLD."doneAt") FROM "_State"; END;
CREATE TABLE "UasPortfolio" (
  "id" TEXT NOT NULL,
  "classId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "reflection" TEXT,
  "externalUrl" TEXT,
  "submittedAt" TEXT,
  "reopenedAt" TEXT,
  PRIMARY KEY ("id"),
  CONSTRAINT "UasPortfolio_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "UasPortfolio_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "UasPortfolio_classId_studentId_key" ON "UasPortfolio" ("classId", "studentId");
CREATE TRIGGER "UasPortfolio_catat_i" AFTER INSERT ON "UasPortfolio" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'UasPortfolio', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "UasPortfolio_catat_u" AFTER UPDATE ON "UasPortfolio" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'UasPortfolio', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'classId', OLD."classId", 'studentId', OLD."studentId", 'reflection', OLD."reflection", 'externalUrl', OLD."externalUrl", 'submittedAt', OLD."submittedAt", 'reopenedAt', OLD."reopenedAt") FROM "_State"; END;
CREATE TRIGGER "UasPortfolio_catat_d" AFTER DELETE ON "UasPortfolio" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'UasPortfolio', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'classId', OLD."classId", 'studentId', OLD."studentId", 'reflection', OLD."reflection", 'externalUrl', OLD."externalUrl", 'submittedAt', OLD."submittedAt", 'reopenedAt', OLD."reopenedAt") FROM "_State"; END;
CREATE TABLE "UasPortfolioItem" (
  "id" TEXT NOT NULL,
  "portfolioId" TEXT NOT NULL,
  "order" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "note" TEXT,
  "isComplete" INTEGER NOT NULL DEFAULT false,
  PRIMARY KEY ("id"),
  CONSTRAINT "UasPortfolioItem_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "UasPortfolio"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "UasPortfolioItem_portfolioId_order_key" ON "UasPortfolioItem" ("portfolioId", "order");
CREATE TRIGGER "UasPortfolioItem_catat_i" AFTER INSERT ON "UasPortfolioItem" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'UasPortfolioItem', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "UasPortfolioItem_catat_u" AFTER UPDATE ON "UasPortfolioItem" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'UasPortfolioItem', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'portfolioId', OLD."portfolioId", 'order', OLD."order", 'title', OLD."title", 'note', OLD."note", 'isComplete', OLD."isComplete") FROM "_State"; END;
CREATE TRIGGER "UasPortfolioItem_catat_d" AFTER DELETE ON "UasPortfolioItem" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'UasPortfolioItem', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'portfolioId', OLD."portfolioId", 'order', OLD."order", 'title', OLD."title", 'note', OLD."note", 'isComplete', OLD."isComplete") FROM "_State"; END;
CREATE TABLE "UnitReadiness" (
  "userId" TEXT NOT NULL,
  "unitId" TEXT NOT NULL,
  "isReady" INTEGER NOT NULL DEFAULT false,
  "readyAt" TEXT,
  "reinforcementSegments" TEXT,
  "closingNeedsGuidance" INTEGER NOT NULL DEFAULT false,
  PRIMARY KEY ("userId", "unitId"),
  CONSTRAINT "UnitReadiness_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "UnitReadiness_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "UnitReadiness_unitId_isReady_idx" ON "UnitReadiness" ("unitId", "isReady");
CREATE TRIGGER "UnitReadiness_catat_i" AFTER INSERT ON "UnitReadiness" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'UnitReadiness', json_array(NEW."userId", NEW."unitId"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "UnitReadiness_catat_u" AFTER UPDATE ON "UnitReadiness" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."userId", OLD."unitId") <> json_array(NEW."userId", NEW."unitId"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'UnitReadiness', json_array(NEW."userId", NEW."unitId"), 'U', json_object('userId', OLD."userId", 'unitId', OLD."unitId", 'isReady', OLD."isReady", 'readyAt', OLD."readyAt", 'reinforcementSegments', OLD."reinforcementSegments", 'closingNeedsGuidance', OLD."closingNeedsGuidance") FROM "_State"; END;
CREATE TRIGGER "UnitReadiness_catat_d" AFTER DELETE ON "UnitReadiness" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'UnitReadiness', json_array(OLD."userId", OLD."unitId"), 'D', json_object('userId', OLD."userId", 'unitId', OLD."unitId", 'isReady', OLD."isReady", 'readyAt', OLD."readyAt", 'reinforcementSegments', OLD."reinforcementSegments", 'closingNeedsGuidance', OLD."closingNeedsGuidance") FROM "_State"; END;
CREATE TABLE "VerificationToken" (
  "identifier" TEXT NOT NULL,
  "token" TEXT NOT NULL,
  "expires" TEXT NOT NULL,
  PRIMARY KEY ("identifier", "token")
);
CREATE TRIGGER "VerificationToken_catat_i" AFTER INSERT ON "VerificationToken" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'VerificationToken', json_array(NEW."identifier", NEW."token"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "VerificationToken_catat_u" AFTER UPDATE ON "VerificationToken" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."identifier", OLD."token") <> json_array(NEW."identifier", NEW."token"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'VerificationToken', json_array(NEW."identifier", NEW."token"), 'U', json_object('identifier', OLD."identifier", 'token', OLD."token", 'expires', OLD."expires") FROM "_State"; END;
CREATE TRIGGER "VerificationToken_catat_d" AFTER DELETE ON "VerificationToken" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'VerificationToken', json_array(OLD."identifier", OLD."token"), 'D', json_object('identifier', OLD."identifier", 'token', OLD."token", 'expires', OLD."expires") FROM "_State"; END;
CREATE TABLE "WorkEditLog" (
  "id" TEXT NOT NULL,
  "workId" TEXT NOT NULL,
  "userId" TEXT,
  "field" TEXT NOT NULL,
  "before" TEXT,
  "after" TEXT,
  "createdAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY ("id"),
  CONSTRAINT "WorkEditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT "WorkEditLog_workId_fkey" FOREIGN KEY ("workId") REFERENCES "TeamStageWork"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "WorkEditLog_workId_createdAt_idx" ON "WorkEditLog" ("workId", "createdAt");
CREATE TRIGGER "WorkEditLog_catat_i" AFTER INSERT ON "WorkEditLog" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'WorkEditLog', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "WorkEditLog_catat_u" AFTER UPDATE ON "WorkEditLog" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'WorkEditLog', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'workId', OLD."workId", 'userId', OLD."userId", 'field', OLD."field", 'before', OLD."before", 'after', OLD."after", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TRIGGER "WorkEditLog_catat_d" AFTER DELETE ON "WorkEditLog" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'WorkEditLog', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'workId', OLD."workId", 'userId', OLD."userId", 'field', OLD."field", 'before', OLD."before", 'after', OLD."after", 'createdAt', OLD."createdAt") FROM "_State"; END;
CREATE TABLE "WorkFile" (
  "id" TEXT NOT NULL,
  "workId" TEXT NOT NULL,
  "uploaderId" TEXT,
  "objectKey" TEXT NOT NULL,
  "uploadId" TEXT,
  "fileName" TEXT NOT NULL,
  "contentType" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "partSize" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'UPLOADING',
  "createdAt" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "completedAt" TEXT,
  PRIMARY KEY ("id"),
  CONSTRAINT "WorkFile_max_200_mib" CHECK ((("sizeBytes" >= 1) AND ("sizeBytes" <= 209715200))),
  CONSTRAINT "WorkFile_uploaderId_fkey" FOREIGN KEY ("uploaderId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT "WorkFile_workId_fkey" FOREIGN KEY ("workId") REFERENCES "TeamStageWork"(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX "WorkFile_objectKey_key" ON "WorkFile" ("objectKey");
CREATE INDEX "WorkFile_workId_status_idx" ON "WorkFile" ("workId", status);
CREATE TRIGGER "WorkFile_catat_i" AFTER INSERT ON "WorkFile" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'WorkFile', json_array(NEW."id"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "WorkFile_catat_u" AFTER UPDATE ON "WorkFile" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."id") <> json_array(NEW."id"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'WorkFile', json_array(NEW."id"), 'U', json_object('id', OLD."id", 'workId', OLD."workId", 'uploaderId', OLD."uploaderId", 'objectKey', OLD."objectKey", 'uploadId', OLD."uploadId", 'fileName', OLD."fileName", 'contentType', OLD."contentType", 'sizeBytes', OLD."sizeBytes", 'partSize', OLD."partSize", 'status', OLD."status", 'createdAt', OLD."createdAt", 'completedAt', OLD."completedAt") FROM "_State"; END;
CREATE TRIGGER "WorkFile_catat_d" AFTER DELETE ON "WorkFile" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), 'WorkFile', json_array(OLD."id"), 'D', json_object('id', OLD."id", 'workId', OLD."workId", 'uploaderId', OLD."uploaderId", 'objectKey', OLD."objectKey", 'uploadId', OLD."uploadId", 'fileName', OLD."fileName", 'contentType', OLD."contentType", 'sizeBytes', OLD."sizeBytes", 'partSize', OLD."partSize", 'status', OLD."status", 'createdAt', OLD."createdAt", 'completedAt', OLD."completedAt") FROM "_State"; END;
CREATE TABLE "_MeetingActivityToSyntaxPhase" (
  "A" TEXT NOT NULL,
  "B" INTEGER NOT NULL,
  PRIMARY KEY ("A", "B"),
  CONSTRAINT "_MeetingActivityToSyntaxPhase_A_fkey" FOREIGN KEY ("A") REFERENCES "MeetingActivity"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "_MeetingActivityToSyntaxPhase_B_fkey" FOREIGN KEY ("B") REFERENCES "SyntaxPhase"(number) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "_MeetingActivityToSyntaxPhase_B_index" ON "_MeetingActivityToSyntaxPhase" ("B");
CREATE TRIGGER "_MeetingActivityToSyntaxPhase_catat_i" AFTER INSERT ON "_MeetingActivityToSyntaxPhase" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), '_MeetingActivityToSyntaxPhase', json_array(NEW."A", NEW."B"), 'I', NULL FROM "_State"; END;
CREATE TRIGGER "_MeetingActivityToSyntaxPhase_catat_u" AFTER UPDATE ON "_MeetingActivityToSyntaxPhase" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE json_array(OLD."A", OLD."B") <> json_array(NEW."A", NEW."B"); INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), '_MeetingActivityToSyntaxPhase', json_array(NEW."A", NEW."B"), 'U', json_object('A', OLD."A", 'B', OLD."B") FROM "_State"; END;
CREATE TRIGGER "_MeetingActivityToSyntaxPhase_catat_d" AFTER DELETE ON "_MeetingActivityToSyntaxPhase" WHEN (SELECT "capture" FROM "_State") = 1 BEGIN INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), '_MeetingActivityToSyntaxPhase', json_array(OLD."A", OLD."B"), 'D', json_object('A', OLD."A", 'B', OLD."B") FROM "_State"; END;
