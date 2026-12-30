-- CreateEnum
CREATE TYPE "Role" AS ENUM ('STUDENT', 'LECTURER', 'COORDINATOR_ADMIN');

-- CreateEnum
CREATE TYPE "ReminderChoice" AS ENUM ('EVENING_BEFORE', 'MORNING_OF', 'DAY_BEFORE', 'OFF');

-- CreateEnum
CREATE TYPE "Moment" AS ENUM ('BEFORE', 'DURING', 'AFTER');

-- CreateEnum
CREATE TYPE "VideoSource" AS ENUM ('YOUTUBE', 'MP4', 'HLS', 'CAPTION_BOARD');

-- CreateEnum
CREATE TYPE "QuestionKind" AS ENUM ('SEGMENT', 'CLOSING');

-- CreateEnum
CREATE TYPE "QuestionStatus" AS ENUM ('OPEN', 'PASSED', 'NEEDS_GUIDANCE');

-- CreateEnum
CREATE TYPE "FacetStatus" AS ENUM ('LOCKED', 'ACTIVE', 'COMPLETED', 'NEEDS_GUIDANCE');

-- CreateEnum
CREATE TYPE "ReminderOrigin" AS ENUM ('SCHEDULED', 'LECTURER');

-- CreateEnum
CREATE TYPE "ReminderStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "SkillKey" AS ENUM ('CRITICAL_THINKING', 'CREATIVITY', 'COMMUNICATION', 'COLLABORATION');

-- CreateEnum
CREATE TYPE "ScoreSource" AS ENUM ('LECTURER', 'PEER', 'SELF');

-- CreateEnum
CREATE TYPE "SkillResultStatus" AS ENUM ('WAITING_LECTURER', 'WAITING_PEER', 'PROVISIONAL', 'FINAL');

-- CreateEnum
CREATE TYPE "WorkStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'REVISION_REQUESTED', 'EMERGENCY_REVISION', 'PASSED');

-- CreateEnum
CREATE TYPE "FileStatus" AS ENUM ('UPLOADING', 'READY');

-- CreateEnum
CREATE TYPE "ValidatorKind" AS ENUM ('LECTURER', 'PARTNER_TEACHER');

-- CreateEnum
CREATE TYPE "FeasibilityCategory" AS ENUM ('VERY_FEASIBLE', 'FEASIBLE_MINOR', 'FAIR_NEEDS_REVISION', 'NOT_FEASIBLE', 'HAZARD_VETO');

-- CreateEnum
CREATE TYPE "StoryStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT NOT NULL,
    "emailVerified" TIMESTAMP(3),
    "image" TEXT,
    "passwordHash" TEXT,
    "role" "Role" NOT NULL DEFAULT 'STUDENT',
    "isDemoSandbox" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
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

    CONSTRAINT "Account_pkey" PRIMARY KEY ("provider","providerAccountId")
);

-- CreateTable
CREATE TABLE "Session" (
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("sessionToken")
);

-- CreateTable
CREATE TABLE "VerificationToken" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VerificationToken_pkey" PRIMARY KEY ("identifier","token")
);

-- CreateTable
CREATE TABLE "Classroom" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "courseName" TEXT NOT NULL,
    "semester" TEXT NOT NULL,
    "joinCode" TEXT NOT NULL,
    "isDemoSandbox" BOOLEAN NOT NULL DEFAULT false,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Classroom_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClassLecturer" (
    "classId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "ClassLecturer_pkey" PRIMARY KEY ("classId","userId")
);

-- CreateTable
CREATE TABLE "Enrollment" (
    "id" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "studentNumber" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "reminderChoice" "ReminderChoice" NOT NULL DEFAULT 'EVENING_BEFORE',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Enrollment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClassInvite" (
    "id" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClassInvite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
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

    CONSTRAINT "Team_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamMembership" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "duty" TEXT,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" TIMESTAMP(3),
    "movedById" TEXT,
    "moveNote" TEXT,

    CONSTRAINT "TeamMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Stage" (
    "id" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "target" DECIMAL(3,2) NOT NULL,
    "deliverable" TEXT NOT NULL,
    "requirement" TEXT NOT NULL,
    "evaluationWindow" TEXT NOT NULL,
    "assessmentDueAt" TIMESTAMP(3),

    CONSTRAINT "Stage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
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
    "startsAt" TIMESTAMP(3),
    "opensAt" TIMESTAMP(3),

    CONSTRAINT "Meeting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MeetingActivity" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "moment" "Moment" NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "tools" TEXT NOT NULL,
    "skills" TEXT NOT NULL,

    CONSTRAINT "MeetingActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgendaItem" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,

    CONSTRAINT "AgendaItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyntaxPhase" (
    "number" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "moment" "Moment" NOT NULL,
    "duration" TEXT NOT NULL,
    "lecturerRole" TEXT NOT NULL,
    "studentRole" TEXT NOT NULL,
    "technology" TEXT NOT NULL,
    "skills" TEXT[],

    CONSTRAINT "SyntaxPhase_pkey" PRIMARY KEY ("number")
);

-- CreateTable
CREATE TABLE "Unit" (
    "id" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "fieldTask" TEXT NOT NULL,

    CONSTRAINT "Unit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MeetingUnit" (
    "meetingId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "isRequired" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "MeetingUnit_pkey" PRIMARY KEY ("meetingId","unitId")
);

-- CreateTable
CREATE TABLE "UnitVideo" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "source" "VideoSource" NOT NULL,
    "url" TEXT,
    "durationSec" INTEGER NOT NULL,
    "maxSegmentSec" INTEGER NOT NULL DEFAULT 240,

    CONSTRAINT "UnitVideo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VideoSegment" (
    "id" TEXT NOT NULL,
    "videoId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "startSec" INTEGER NOT NULL,
    "endSec" INTEGER NOT NULL,
    "transcript" TEXT[],

    CONSTRAINT "VideoSegment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Question" (
    "id" TEXT NOT NULL,
    "videoId" TEXT NOT NULL,
    "kind" "QuestionKind" NOT NULL,
    "segmentId" TEXT,
    "prompt" TEXT NOT NULL,

    CONSTRAINT "Question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionOption" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "isCorrect" BOOLEAN NOT NULL,
    "feedback" TEXT NOT NULL,

    CONSTRAINT "QuestionOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reading" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "discussionQuestion" TEXT,
    "references" TEXT,

    CONSTRAINT "Reading_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SegmentWatch" (
    "userId" TEXT NOT NULL,
    "segmentId" TEXT NOT NULL,
    "maxWatchedSec" INTEGER NOT NULL DEFAULT 0,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "SegmentWatch_pkey" PRIMARY KEY ("userId","segmentId")
);

-- CreateTable
CREATE TABLE "QuizAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "optionId" TEXT NOT NULL,
    "attemptNo" INTEGER NOT NULL,
    "isCorrect" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuizAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionProgress" (
    "userId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "status" "QuestionStatus" NOT NULL DEFAULT 'OPEN',
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "QuestionProgress_pkey" PRIMARY KEY ("userId","questionId")
);

-- CreateTable
CREATE TABLE "ReadingMark" (
    "userId" TEXT NOT NULL,
    "readingId" TEXT NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReadingMark_pkey" PRIMARY KEY ("userId","readingId")
);

-- CreateTable
CREATE TABLE "ForumPost" (
    "id" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ForumPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UnitReadiness" (
    "userId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "isReady" BOOLEAN NOT NULL DEFAULT false,
    "readyAt" TIMESTAMP(3),
    "reinforcementSegments" INTEGER[],
    "closingNeedsGuidance" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "UnitReadiness_pkey" PRIMARY KEY ("userId","unitId")
);

-- CreateTable
CREATE TABLE "MeetingProgress" (
    "userId" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "status" "FacetStatus" NOT NULL DEFAULT 'LOCKED',
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "MeetingProgress_pkey" PRIMARY KEY ("userId","meetingId")
);

-- CreateTable
CREATE TABLE "OpeningPlanItem" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "minutes" INTEGER NOT NULL DEFAULT 5,
    "questionId" TEXT,
    "forumPostId" TEXT,

    CONSTRAINT "OpeningPlanItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "href" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReminderJob" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "origin" "ReminderOrigin" NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "scheduledFor" TIMESTAMP(3) NOT NULL,
    "message" TEXT NOT NULL,
    "status" "ReminderStatus" NOT NULL DEFAULT 'PENDING',
    "tries" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "ReminderJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Skill" (
    "key" "SkillKey" NOT NULL,
    "order" INTEGER NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Skill_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "SkillIndicator" (
    "id" TEXT NOT NULL,
    "skillKey" "SkillKey" NOT NULL,
    "order" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,

    CONSTRAINT "SkillIndicator_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SkillLevel" (
    "skillKey" "SkillKey" NOT NULL,
    "score" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "descriptor" TEXT NOT NULL,

    CONSTRAINT "SkillLevel_pkey" PRIMARY KEY ("skillKey","score")
);

-- CreateTable
CREATE TABLE "SkillStageFocus" (
    "skillKey" "SkillKey" NOT NULL,
    "stageNumber" INTEGER NOT NULL,
    "performance" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,

    CONSTRAINT "SkillStageFocus_pkey" PRIMARY KEY ("skillKey","stageNumber")
);

-- CreateTable
CREATE TABLE "SkillScore" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "indicatorId" TEXT NOT NULL,
    "assessorId" TEXT NOT NULL,
    "source" "ScoreSource" NOT NULL,
    "score" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkillScore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SkillStageResult" (
    "studentId" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "skillKey" "SkillKey" NOT NULL,
    "lecturerAvg" DECIMAL(4,2),
    "peerAvg" DECIMAL(4,2),
    "selfAvg" DECIMAL(4,2),
    "finalScore" DECIMAL(4,2),
    "peerCount" INTEGER NOT NULL DEFAULT 0,
    "status" "SkillResultStatus" NOT NULL DEFAULT 'WAITING_LECTURER',
    "metTarget" BOOLEAN,
    "finalizedById" TEXT,
    "finalizedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkillStageResult_pkey" PRIMARY KEY ("studentId","stageId","skillKey")
);

-- CreateTable
CREATE TABLE "ImprovementAction" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "skillKey" "SkillKey" NOT NULL,
    "requestNote" TEXT,
    "action" TEXT,
    "visibleAt" TEXT,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedAt" TIMESTAMP(3),

    CONSTRAINT "ImprovementAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UasPortfolio" (
    "id" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "reflection" TEXT,
    "externalUrl" TEXT,
    "submittedAt" TIMESTAMP(3),
    "reopenedAt" TIMESTAMP(3),

    CONSTRAINT "UasPortfolio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UasPortfolioItem" (
    "id" TEXT NOT NULL,
    "portfolioId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "note" TEXT,
    "isComplete" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "UasPortfolioItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamTask" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "assigneeId" TEXT,
    "doneAt" TIMESTAMP(3),

    CONSTRAINT "TeamTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamStageWork" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "status" "WorkStatus" NOT NULL DEFAULT 'DRAFT',
    "tpackContent" TEXT NOT NULL DEFAULT '',
    "tpackPedagogy" TEXT NOT NULL DEFAULT '',
    "tpackTechnology" TEXT NOT NULL DEFAULT '',
    "externalUrl" TEXT,
    "submittedAt" TIMESTAMP(3),
    "submittedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeamStageWork_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiNote" (
    "id" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "tool" TEXT NOT NULL,
    "assistedPart" TEXT NOT NULL,
    "verification" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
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
    "status" "FileStatus" NOT NULL DEFAULT 'UPLOADING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "WorkFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkEditLog" (
    "id" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "userId" TEXT,
    "field" TEXT NOT NULL,
    "before" TEXT,
    "after" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkEditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RevisionEntry" (
    "id" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "source" "ValidatorKind" NOT NULL,
    "feedback" TEXT NOT NULL,
    "decision" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RevisionEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PeerReviewPair" (
    "id" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "reviewerTeamId" TEXT NOT NULL,
    "targetTeamId" TEXT NOT NULL,

    CONSTRAINT "PeerReviewPair_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PeerReview" (
    "id" TEXT NOT NULL,
    "pairId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "praise" TEXT NOT NULL,
    "suggestion" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PeerReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StageIndicator" (
    "id" TEXT NOT NULL,
    "stageNumber" INTEGER NOT NULL,
    "order" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "criterion" TEXT NOT NULL,
    "assessor" TEXT NOT NULL,

    CONSTRAINT "StageIndicator_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StageEvaluation" (
    "id" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "evaluatorId" TEXT,
    "percent" INTEGER NOT NULL,
    "hasScoreOne" BOOLEAN NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "note" TEXT,
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StageEvaluation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StageEvaluationScore" (
    "evaluationId" TEXT NOT NULL,
    "indicatorId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,

    CONSTRAINT "StageEvaluationScore_pkey" PRIMARY KEY ("evaluationId","indicatorId")
);

-- CreateTable
CREATE TABLE "TeacherInvite" (
    "id" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "teacherName" TEXT NOT NULL,
    "email" TEXT,
    "school" TEXT,
    "invitedById" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeacherInvite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ValidationAspect" (
    "id" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,

    CONSTRAINT "ValidationAspect_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductValidation" (
    "id" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "kind" "ValidatorKind" NOT NULL,
    "inviteId" TEXT,
    "lecturerId" TEXT,
    "percent" DECIMAL(5,2) NOT NULL,
    "category" "FeasibilityCategory" NOT NULL,
    "hasHazard" BOOLEAN NOT NULL DEFAULT false,
    "hazardNote" TEXT,
    "hazardResolvedAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductValidation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductValidationScore" (
    "validationId" TEXT NOT NULL,
    "aspectId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "suggestion" TEXT,

    CONSTRAINT "ProductValidationScore_pkey" PRIMARY KEY ("validationId","aspectId")
);

-- CreateTable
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
    "status" "StoryStatus" NOT NULL DEFAULT 'PENDING',
    "moderationNote" TEXT,
    "moderatedById" TEXT,
    "moderatedAt" TIMESTAMP(3),
    "isDemoSandbox" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Story_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_MeetingActivityToSyntaxPhase" (
    "A" TEXT NOT NULL,
    "B" INTEGER NOT NULL,

    CONSTRAINT "_MeetingActivityToSyntaxPhase_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Account_userId_idx" ON "Account"("userId");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Classroom_joinCode_key" ON "Classroom"("joinCode");

-- CreateIndex
CREATE INDEX "Classroom_isDemoSandbox_idx" ON "Classroom"("isDemoSandbox");

-- CreateIndex
CREATE INDEX "ClassLecturer_userId_idx" ON "ClassLecturer"("userId");

-- CreateIndex
CREATE INDEX "Enrollment_userId_idx" ON "Enrollment"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Enrollment_classId_userId_key" ON "Enrollment"("classId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "ClassInvite_classId_email_key" ON "ClassInvite"("classId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "Team_classId_number_key" ON "Team"("classId", "number");

-- CreateIndex
CREATE INDEX "TeamMembership_teamId_leftAt_idx" ON "TeamMembership"("teamId", "leftAt");

-- CreateIndex
CREATE INDEX "TeamMembership_userId_leftAt_idx" ON "TeamMembership"("userId", "leftAt");

-- CreateIndex
CREATE UNIQUE INDEX "Stage_classId_number_key" ON "Stage"("classId", "number");

-- CreateIndex
CREATE INDEX "Meeting_startsAt_idx" ON "Meeting"("startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "Meeting_classId_number_key" ON "Meeting"("classId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "MeetingActivity_meetingId_moment_key" ON "MeetingActivity"("meetingId", "moment");

-- CreateIndex
CREATE UNIQUE INDEX "AgendaItem_meetingId_order_key" ON "AgendaItem"("meetingId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "Unit_classId_number_key" ON "Unit"("classId", "number");

-- CreateIndex
CREATE INDEX "MeetingUnit_unitId_idx" ON "MeetingUnit"("unitId");

-- CreateIndex
CREATE UNIQUE INDEX "UnitVideo_unitId_key" ON "UnitVideo"("unitId");

-- CreateIndex
CREATE UNIQUE INDEX "VideoSegment_videoId_order_key" ON "VideoSegment"("videoId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "Question_segmentId_key" ON "Question"("segmentId");

-- CreateIndex
CREATE INDEX "Question_videoId_idx" ON "Question"("videoId");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionOption_questionId_order_key" ON "QuestionOption"("questionId", "order");

-- CreateIndex
CREATE INDEX "Reading_unitId_idx" ON "Reading"("unitId");

-- CreateIndex
CREATE INDEX "SegmentWatch_segmentId_idx" ON "SegmentWatch"("segmentId");

-- CreateIndex
CREATE INDEX "QuizAttempt_questionId_idx" ON "QuizAttempt"("questionId");

-- CreateIndex
CREATE UNIQUE INDEX "QuizAttempt_userId_questionId_attemptNo_key" ON "QuizAttempt"("userId", "questionId", "attemptNo");

-- CreateIndex
CREATE INDEX "QuestionProgress_questionId_status_idx" ON "QuestionProgress"("questionId", "status");

-- CreateIndex
CREATE INDEX "ReadingMark_readingId_idx" ON "ReadingMark"("readingId");

-- CreateIndex
CREATE INDEX "ForumPost_unitId_authorId_idx" ON "ForumPost"("unitId", "authorId");

-- CreateIndex
CREATE INDEX "ForumPost_classId_idx" ON "ForumPost"("classId");

-- CreateIndex
CREATE INDEX "UnitReadiness_unitId_isReady_idx" ON "UnitReadiness"("unitId", "isReady");

-- CreateIndex
CREATE INDEX "MeetingProgress_meetingId_idx" ON "MeetingProgress"("meetingId");

-- CreateIndex
CREATE UNIQUE INDEX "OpeningPlanItem_meetingId_order_key" ON "OpeningPlanItem"("meetingId", "order");

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_idx" ON "Notification"("userId", "readAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReminderJob_dedupeKey_key" ON "ReminderJob"("dedupeKey");

-- CreateIndex
CREATE INDEX "ReminderJob_status_scheduledFor_idx" ON "ReminderJob"("status", "scheduledFor");

-- CreateIndex
CREATE UNIQUE INDEX "Skill_order_key" ON "Skill"("order");

-- CreateIndex
CREATE UNIQUE INDEX "SkillIndicator_skillKey_order_key" ON "SkillIndicator"("skillKey", "order");

-- CreateIndex
CREATE INDEX "SkillScore_stageId_studentId_idx" ON "SkillScore"("stageId", "studentId");

-- CreateIndex
CREATE INDEX "SkillScore_assessorId_idx" ON "SkillScore"("assessorId");

-- CreateIndex
CREATE UNIQUE INDEX "SkillScore_studentId_stageId_indicatorId_assessorId_source_key" ON "SkillScore"("studentId", "stageId", "indicatorId", "assessorId", "source");

-- CreateIndex
CREATE INDEX "SkillStageResult_stageId_metTarget_idx" ON "SkillStageResult"("stageId", "metTarget");

-- CreateIndex
CREATE UNIQUE INDEX "ImprovementAction_studentId_stageId_skillKey_key" ON "ImprovementAction"("studentId", "stageId", "skillKey");

-- CreateIndex
CREATE UNIQUE INDEX "UasPortfolio_classId_studentId_key" ON "UasPortfolio"("classId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "UasPortfolioItem_portfolioId_order_key" ON "UasPortfolioItem"("portfolioId", "order");

-- CreateIndex
CREATE INDEX "TeamTask_teamId_stageId_idx" ON "TeamTask"("teamId", "stageId");

-- CreateIndex
CREATE UNIQUE INDEX "TeamStageWork_teamId_stageId_key" ON "TeamStageWork"("teamId", "stageId");

-- CreateIndex
CREATE INDEX "AiNote_workId_idx" ON "AiNote"("workId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkFile_objectKey_key" ON "WorkFile"("objectKey");

-- CreateIndex
CREATE INDEX "WorkFile_workId_status_idx" ON "WorkFile"("workId", "status");

-- CreateIndex
CREATE INDEX "WorkEditLog_workId_createdAt_idx" ON "WorkEditLog"("workId", "createdAt");

-- CreateIndex
CREATE INDEX "RevisionEntry_workId_idx" ON "RevisionEntry"("workId");

-- CreateIndex
CREATE UNIQUE INDEX "PeerReviewPair_stageId_reviewerTeamId_key" ON "PeerReviewPair"("stageId", "reviewerTeamId");

-- CreateIndex
CREATE UNIQUE INDEX "PeerReviewPair_stageId_targetTeamId_key" ON "PeerReviewPair"("stageId", "targetTeamId");

-- CreateIndex
CREATE UNIQUE INDEX "PeerReview_pairId_authorId_key" ON "PeerReview"("pairId", "authorId");

-- CreateIndex
CREATE UNIQUE INDEX "StageIndicator_stageNumber_order_key" ON "StageIndicator"("stageNumber", "order");

-- CreateIndex
CREATE UNIQUE INDEX "StageEvaluation_workId_round_key" ON "StageEvaluation"("workId", "round");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherInvite_tokenHash_key" ON "TeacherInvite"("tokenHash");

-- CreateIndex
CREATE INDEX "TeacherInvite_workId_idx" ON "TeacherInvite"("workId");

-- CreateIndex
CREATE UNIQUE INDEX "ValidationAspect_order_key" ON "ValidationAspect"("order");

-- CreateIndex
CREATE UNIQUE INDEX "ProductValidation_inviteId_key" ON "ProductValidation"("inviteId");

-- CreateIndex
CREATE INDEX "ProductValidation_workId_kind_idx" ON "ProductValidation"("workId", "kind");

-- CreateIndex
CREATE INDEX "Story_status_isDemoSandbox_createdAt_idx" ON "Story"("status", "isDemoSandbox", "createdAt");

-- CreateIndex
CREATE INDEX "_MeetingActivityToSyntaxPhase_B_index" ON "_MeetingActivityToSyntaxPhase"("B");

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassLecturer" ADD CONSTRAINT "ClassLecturer_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassLecturer" ADD CONSTRAINT "ClassLecturer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassInvite" ADD CONSTRAINT "ClassInvite_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Team" ADD CONSTRAINT "Team_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Team" ADD CONSTRAINT "Team_leaderId_fkey" FOREIGN KEY ("leaderId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamMembership" ADD CONSTRAINT "TeamMembership_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamMembership" ADD CONSTRAINT "TeamMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Stage" ADD CONSTRAINT "Stage_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Meeting" ADD CONSTRAINT "Meeting_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Meeting" ADD CONSTRAINT "Meeting_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "Stage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeetingActivity" ADD CONSTRAINT "MeetingActivity_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgendaItem" ADD CONSTRAINT "AgendaItem_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Unit" ADD CONSTRAINT "Unit_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeetingUnit" ADD CONSTRAINT "MeetingUnit_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeetingUnit" ADD CONSTRAINT "MeetingUnit_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnitVideo" ADD CONSTRAINT "UnitVideo_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoSegment" ADD CONSTRAINT "VideoSegment_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "UnitVideo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "UnitVideo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_segmentId_fkey" FOREIGN KEY ("segmentId") REFERENCES "VideoSegment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionOption" ADD CONSTRAINT "QuestionOption_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reading" ADD CONSTRAINT "Reading_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SegmentWatch" ADD CONSTRAINT "SegmentWatch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SegmentWatch" ADD CONSTRAINT "SegmentWatch_segmentId_fkey" FOREIGN KEY ("segmentId") REFERENCES "VideoSegment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizAttempt" ADD CONSTRAINT "QuizAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizAttempt" ADD CONSTRAINT "QuizAttempt_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizAttempt" ADD CONSTRAINT "QuizAttempt_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "QuestionOption"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionProgress" ADD CONSTRAINT "QuestionProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionProgress" ADD CONSTRAINT "QuestionProgress_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReadingMark" ADD CONSTRAINT "ReadingMark_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReadingMark" ADD CONSTRAINT "ReadingMark_readingId_fkey" FOREIGN KEY ("readingId") REFERENCES "Reading"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ForumPost" ADD CONSTRAINT "ForumPost_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ForumPost" ADD CONSTRAINT "ForumPost_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ForumPost" ADD CONSTRAINT "ForumPost_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnitReadiness" ADD CONSTRAINT "UnitReadiness_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnitReadiness" ADD CONSTRAINT "UnitReadiness_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeetingProgress" ADD CONSTRAINT "MeetingProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeetingProgress" ADD CONSTRAINT "MeetingProgress_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpeningPlanItem" ADD CONSTRAINT "OpeningPlanItem_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpeningPlanItem" ADD CONSTRAINT "OpeningPlanItem_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpeningPlanItem" ADD CONSTRAINT "OpeningPlanItem_forumPostId_fkey" FOREIGN KEY ("forumPostId") REFERENCES "ForumPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReminderJob" ADD CONSTRAINT "ReminderJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReminderJob" ADD CONSTRAINT "ReminderJob_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillIndicator" ADD CONSTRAINT "SkillIndicator_skillKey_fkey" FOREIGN KEY ("skillKey") REFERENCES "Skill"("key") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillLevel" ADD CONSTRAINT "SkillLevel_skillKey_fkey" FOREIGN KEY ("skillKey") REFERENCES "Skill"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillStageFocus" ADD CONSTRAINT "SkillStageFocus_skillKey_fkey" FOREIGN KEY ("skillKey") REFERENCES "Skill"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillScore" ADD CONSTRAINT "SkillScore_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillScore" ADD CONSTRAINT "SkillScore_assessorId_fkey" FOREIGN KEY ("assessorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillScore" ADD CONSTRAINT "SkillScore_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "Stage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillScore" ADD CONSTRAINT "SkillScore_indicatorId_fkey" FOREIGN KEY ("indicatorId") REFERENCES "SkillIndicator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillStageResult" ADD CONSTRAINT "SkillStageResult_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillStageResult" ADD CONSTRAINT "SkillStageResult_finalizedById_fkey" FOREIGN KEY ("finalizedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillStageResult" ADD CONSTRAINT "SkillStageResult_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "Stage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillStageResult" ADD CONSTRAINT "SkillStageResult_skillKey_fkey" FOREIGN KEY ("skillKey") REFERENCES "Skill"("key") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImprovementAction" ADD CONSTRAINT "ImprovementAction_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImprovementAction" ADD CONSTRAINT "ImprovementAction_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "Stage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImprovementAction" ADD CONSTRAINT "ImprovementAction_skillKey_fkey" FOREIGN KEY ("skillKey") REFERENCES "Skill"("key") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UasPortfolio" ADD CONSTRAINT "UasPortfolio_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UasPortfolio" ADD CONSTRAINT "UasPortfolio_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UasPortfolioItem" ADD CONSTRAINT "UasPortfolioItem_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "UasPortfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamTask" ADD CONSTRAINT "TeamTask_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamTask" ADD CONSTRAINT "TeamTask_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "Stage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamTask" ADD CONSTRAINT "TeamTask_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamStageWork" ADD CONSTRAINT "TeamStageWork_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamStageWork" ADD CONSTRAINT "TeamStageWork_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "Stage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamStageWork" ADD CONSTRAINT "TeamStageWork_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiNote" ADD CONSTRAINT "AiNote_workId_fkey" FOREIGN KEY ("workId") REFERENCES "TeamStageWork"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkFile" ADD CONSTRAINT "WorkFile_workId_fkey" FOREIGN KEY ("workId") REFERENCES "TeamStageWork"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkFile" ADD CONSTRAINT "WorkFile_uploaderId_fkey" FOREIGN KEY ("uploaderId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkEditLog" ADD CONSTRAINT "WorkEditLog_workId_fkey" FOREIGN KEY ("workId") REFERENCES "TeamStageWork"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkEditLog" ADD CONSTRAINT "WorkEditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevisionEntry" ADD CONSTRAINT "RevisionEntry_workId_fkey" FOREIGN KEY ("workId") REFERENCES "TeamStageWork"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeerReviewPair" ADD CONSTRAINT "PeerReviewPair_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "Stage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeerReviewPair" ADD CONSTRAINT "PeerReviewPair_reviewerTeamId_fkey" FOREIGN KEY ("reviewerTeamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeerReviewPair" ADD CONSTRAINT "PeerReviewPair_targetTeamId_fkey" FOREIGN KEY ("targetTeamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeerReview" ADD CONSTRAINT "PeerReview_pairId_fkey" FOREIGN KEY ("pairId") REFERENCES "PeerReviewPair"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeerReview" ADD CONSTRAINT "PeerReview_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StageEvaluation" ADD CONSTRAINT "StageEvaluation_workId_fkey" FOREIGN KEY ("workId") REFERENCES "TeamStageWork"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StageEvaluation" ADD CONSTRAINT "StageEvaluation_evaluatorId_fkey" FOREIGN KEY ("evaluatorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StageEvaluationScore" ADD CONSTRAINT "StageEvaluationScore_evaluationId_fkey" FOREIGN KEY ("evaluationId") REFERENCES "StageEvaluation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StageEvaluationScore" ADD CONSTRAINT "StageEvaluationScore_indicatorId_fkey" FOREIGN KEY ("indicatorId") REFERENCES "StageIndicator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherInvite" ADD CONSTRAINT "TeacherInvite_workId_fkey" FOREIGN KEY ("workId") REFERENCES "TeamStageWork"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherInvite" ADD CONSTRAINT "TeacherInvite_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductValidation" ADD CONSTRAINT "ProductValidation_workId_fkey" FOREIGN KEY ("workId") REFERENCES "TeamStageWork"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductValidation" ADD CONSTRAINT "ProductValidation_inviteId_fkey" FOREIGN KEY ("inviteId") REFERENCES "TeacherInvite"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductValidation" ADD CONSTRAINT "ProductValidation_lecturerId_fkey" FOREIGN KEY ("lecturerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductValidationScore" ADD CONSTRAINT "ProductValidationScore_validationId_fkey" FOREIGN KEY ("validationId") REFERENCES "ProductValidation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductValidationScore" ADD CONSTRAINT "ProductValidationScore_aspectId_fkey" FOREIGN KEY ("aspectId") REFERENCES "ValidationAspect"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Story" ADD CONSTRAINT "Story_moderatedById_fkey" FOREIGN KEY ("moderatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_MeetingActivityToSyntaxPhase" ADD CONSTRAINT "_MeetingActivityToSyntaxPhase_A_fkey" FOREIGN KEY ("A") REFERENCES "MeetingActivity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_MeetingActivityToSyntaxPhase" ADD CONSTRAINT "_MeetingActivityToSyntaxPhase_B_fkey" FOREIGN KEY ("B") REFERENCES "SyntaxPhase"("number") ON DELETE CASCADE ON UPDATE CASCADE;

-- Pagar terakhir di database untuk kontrak skor dan batas percobaan.
ALTER TABLE "SkillScore" ADD CONSTRAINT "SkillScore_score_range" CHECK ("score" BETWEEN 1 AND 4);
ALTER TABLE "SkillScore" ADD CONSTRAINT "SkillScore_source_assessor" CHECK (("source" = 'SELF') = ("assessorId" = "studentId"));
ALTER TABLE "StageEvaluationScore" ADD CONSTRAINT "StageEvaluationScore_score_range" CHECK ("score" BETWEEN 1 AND 4);
ALTER TABLE "ProductValidationScore" ADD CONSTRAINT "ProductValidationScore_score_range" CHECK ("score" BETWEEN 1 AND 4);
ALTER TABLE "QuizAttempt" ADD CONSTRAINT "QuizAttempt_max_three" CHECK ("attemptNo" BETWEEN 1 AND 3);
ALTER TABLE "QuestionProgress" ADD CONSTRAINT "QuestionProgress_max_three" CHECK ("attempts" BETWEEN 0 AND 3);
ALTER TABLE "VideoSegment" ADD CONSTRAINT "VideoSegment_range" CHECK ("startSec" >= 0 AND "endSec" > "startSec");
ALTER TABLE "WorkFile" ADD CONSTRAINT "WorkFile_max_200_mib" CHECK ("sizeBytes" BETWEEN 1 AND 209715200);
ALTER TABLE "PeerReviewPair" ADD CONSTRAINT "PeerReviewPair_not_self" CHECK ("reviewerTeamId" <> "targetTeamId");
ALTER TABLE "OpeningPlanItem" ADD CONSTRAINT "OpeningPlanItem_one_source" CHECK (num_nonnulls("questionId", "forumPostId") = 1);

-- Satu mahasiswa hanya aktif di satu baris keanggotaan per tim.
CREATE UNIQUE INDEX "TeamMembership_active_unique" ON "TeamMembership" ("teamId", "userId") WHERE "leftAt" IS NULL;
