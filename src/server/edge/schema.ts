// Dibuat oleh scripts/d1-schema.mts. Jangan disunting langsung.
export type ColumnKind = "text" | "enum" | "int" | "float" | "bool" | "date" | "list" | "ints" | `num${number}`;
export interface TableInfo {
  columns: Record<string, ColumnKind>;
  pk: string[];
  /** Kolom yang aman diberi nilai sementara saat nilai unik bertukar. */
  park: string[];
  uniques: { columns: string[]; where: string | null }[];
  parents: { columns: string[]; table: string; refs: string[]; onDelete: string }[];
}
export const SCHEMA_VERSION = "20261227060000_developer_settings";
/** Urut dari induk ke anak. */
export const TABLES: Record<string, TableInfo> = {
 "User": {
  "park": [
   "email"
  ],
  "columns": {
   "id": "text",
   "name": "text",
   "email": "text",
   "emailVerified": "date",
   "image": "text",
   "passwordHash": "text",
   "role": "enum",
   "isDemoSandbox": "bool",
   "createdAt": "date",
   "updatedAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "email"
    ],
    "where": null
   }
  ],
  "parents": []
 },
 "Account": {
  "park": [],
  "columns": {
   "userId": "text",
   "type": "text",
   "provider": "text",
   "providerAccountId": "text",
   "refresh_token": "text",
   "access_token": "text",
   "expires_at": "int",
   "token_type": "text",
   "scope": "text",
   "id_token": "text",
   "session_state": "text"
  },
  "pk": [
   "provider",
   "providerAccountId"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "userId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "Classroom": {
  "park": [
   "joinCode"
  ],
  "columns": {
   "id": "text",
   "name": "text",
   "courseName": "text",
   "semester": "text",
   "joinCode": "text",
   "isDemoSandbox": "bool",
   "archivedAt": "date",
   "createdAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "joinCode"
    ],
    "where": null
   }
  ],
  "parents": []
 },
 "Stage": {
  "park": [
   "classId"
  ],
  "columns": {
   "id": "text",
   "classId": "text",
   "number": "int",
   "name": "text",
   "target": "num2",
   "deliverable": "text",
   "requirement": "text",
   "evaluationWindow": "text",
   "assessmentDueAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "classId",
     "number"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "classId"
    ],
    "table": "Classroom",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "Meeting": {
  "park": [
   "classId"
  ],
  "columns": {
   "id": "text",
   "classId": "text",
   "stageId": "text",
   "number": "int",
   "title": "text",
   "shortTitle": "text",
   "objective": "text",
   "output": "text",
   "materialNote": "text",
   "note": "text",
   "durationMin": "int",
   "startsAt": "date",
   "opensAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "classId",
     "number"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "classId"
    ],
    "table": "Classroom",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "stageId"
    ],
    "table": "Stage",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "AgendaItem": {
  "park": [
   "meetingId"
  ],
  "columns": {
   "id": "text",
   "meetingId": "text",
   "order": "int",
   "title": "text",
   "description": "text",
   "minutes": "int"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "meetingId",
     "order"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "meetingId"
    ],
    "table": "Meeting",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "Team": {
  "park": [
   "classId"
  ],
  "columns": {
   "id": "text",
   "classId": "text",
   "number": "int",
   "name": "text",
   "leaderId": "text",
   "productTitle": "text",
   "productBrief": "text",
   "targetGrade": "text",
   "partnerSchool": "text"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "classId",
     "number"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "classId"
    ],
    "table": "Classroom",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "leaderId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "null"
   }
  ]
 },
 "TeamStageWork": {
  "park": [
   "teamId"
  ],
  "columns": {
   "id": "text",
   "teamId": "text",
   "stageId": "text",
   "status": "enum",
   "tpackContent": "text",
   "tpackPedagogy": "text",
   "tpackTechnology": "text",
   "externalUrl": "text",
   "submittedAt": "date",
   "submittedById": "text",
   "updatedAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "teamId",
     "stageId"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "stageId"
    ],
    "table": "Stage",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "submittedById"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "null"
   },
   {
    "columns": [
     "teamId"
    ],
    "table": "Team",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "AiNote": {
  "park": [],
  "columns": {
   "id": "text",
   "workId": "text",
   "tool": "text",
   "assistedPart": "text",
   "verification": "text",
   "createdAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "workId"
    ],
    "table": "TeamStageWork",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "ClassInvite": {
  "park": [
   "classId"
  ],
  "columns": {
   "id": "text",
   "classId": "text",
   "email": "text",
   "acceptedAt": "date",
   "createdAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "classId",
     "email"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "classId"
    ],
    "table": "Classroom",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "ClassLecturer": {
  "park": [],
  "columns": {
   "classId": "text",
   "userId": "text"
  },
  "pk": [
   "classId",
   "userId"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "classId"
    ],
    "table": "Classroom",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "userId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "Enrollment": {
  "park": [
   "classId"
  ],
  "columns": {
   "id": "text",
   "classId": "text",
   "userId": "text",
   "studentNumber": "text",
   "isActive": "bool",
   "reminderChoice": "enum",
   "joinedAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "classId",
     "userId"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "classId"
    ],
    "table": "Classroom",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "userId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "Unit": {
  "park": [
   "classId"
  ],
  "columns": {
   "id": "text",
   "classId": "text",
   "number": "int",
   "title": "text",
   "description": "text",
   "fieldTask": "text"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "classId",
     "number"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "classId"
    ],
    "table": "Classroom",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "ForumPost": {
  "park": [],
  "columns": {
   "id": "text",
   "classId": "text",
   "unitId": "text",
   "authorId": "text",
   "body": "text",
   "createdAt": "date",
   "updatedAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "authorId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "classId"
    ],
    "table": "Classroom",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "unitId"
    ],
    "table": "Unit",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "Skill": {
  "park": [
   "order"
  ],
  "columns": {
   "key": "enum",
   "order": "int",
   "name": "text"
  },
  "pk": [
   "key"
  ],
  "uniques": [
   {
    "columns": [
     "order"
    ],
    "where": null
   }
  ],
  "parents": []
 },
 "ImprovementAction": {
  "park": [
   "studentId"
  ],
  "columns": {
   "id": "text",
   "studentId": "text",
   "stageId": "text",
   "skillKey": "enum",
   "requestNote": "text",
   "action": "text",
   "visibleAt": "text",
   "requestedAt": "date",
   "submittedAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "studentId",
     "stageId",
     "skillKey"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "skillKey"
    ],
    "table": "Skill",
    "refs": [
     "key"
    ],
    "onDelete": "restrict"
   },
   {
    "columns": [
     "stageId"
    ],
    "table": "Stage",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "studentId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "MeetingActivity": {
  "park": [
   "meetingId"
  ],
  "columns": {
   "id": "text",
   "meetingId": "text",
   "moment": "enum",
   "label": "text",
   "description": "text",
   "tools": "text",
   "skills": "text"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "meetingId",
     "moment"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "meetingId"
    ],
    "table": "Meeting",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "MeetingProgress": {
  "park": [],
  "columns": {
   "userId": "text",
   "meetingId": "text",
   "status": "enum",
   "completedAt": "date"
  },
  "pk": [
   "userId",
   "meetingId"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "meetingId"
    ],
    "table": "Meeting",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "userId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "MeetingUnit": {
  "park": [],
  "columns": {
   "meetingId": "text",
   "unitId": "text",
   "isRequired": "bool"
  },
  "pk": [
   "meetingId",
   "unitId"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "meetingId"
    ],
    "table": "Meeting",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "unitId"
    ],
    "table": "Unit",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "Notification": {
  "park": [],
  "columns": {
   "id": "text",
   "userId": "text",
   "title": "text",
   "body": "text",
   "href": "text",
   "readAt": "date",
   "createdAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "userId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "UnitVideo": {
  "park": [
   "unitId"
  ],
  "columns": {
   "id": "text",
   "unitId": "text",
   "source": "enum",
   "url": "text",
   "durationSec": "int",
   "maxSegmentSec": "int"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "unitId"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "unitId"
    ],
    "table": "Unit",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "VideoSegment": {
  "park": [
   "videoId"
  ],
  "columns": {
   "id": "text",
   "videoId": "text",
   "order": "int",
   "title": "text",
   "startSec": "int",
   "endSec": "int",
   "transcript": "list"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "videoId",
     "order"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "videoId"
    ],
    "table": "UnitVideo",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "Question": {
  "park": [
   "segmentId"
  ],
  "columns": {
   "id": "text",
   "videoId": "text",
   "kind": "enum",
   "segmentId": "text",
   "prompt": "text"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "segmentId"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "segmentId"
    ],
    "table": "VideoSegment",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "videoId"
    ],
    "table": "UnitVideo",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "OpeningPlanItem": {
  "park": [
   "meetingId"
  ],
  "columns": {
   "id": "text",
   "meetingId": "text",
   "order": "int",
   "minutes": "int",
   "questionId": "text",
   "forumPostId": "text"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "meetingId",
     "order"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "forumPostId"
    ],
    "table": "ForumPost",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "meetingId"
    ],
    "table": "Meeting",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "questionId"
    ],
    "table": "Question",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "PeerReviewPair": {
  "park": [
   "stageId"
  ],
  "columns": {
   "id": "text",
   "stageId": "text",
   "reviewerTeamId": "text",
   "targetTeamId": "text"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "stageId",
     "reviewerTeamId"
    ],
    "where": null
   },
   {
    "columns": [
     "stageId",
     "targetTeamId"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "reviewerTeamId"
    ],
    "table": "Team",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "stageId"
    ],
    "table": "Stage",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "targetTeamId"
    ],
    "table": "Team",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "PeerReview": {
  "park": [
   "pairId"
  ],
  "columns": {
   "id": "text",
   "pairId": "text",
   "authorId": "text",
   "praise": "text",
   "suggestion": "text",
   "createdAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "pairId",
     "authorId"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "authorId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "pairId"
    ],
    "table": "PeerReviewPair",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "TeacherInvite": {
  "park": [
   "tokenHash"
  ],
  "columns": {
   "id": "text",
   "workId": "text",
   "tokenHash": "text",
   "teacherName": "text",
   "email": "text",
   "school": "text",
   "invitedById": "text",
   "expiresAt": "date",
   "revokedAt": "date",
   "createdAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "tokenHash"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "invitedById"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "null"
   },
   {
    "columns": [
     "workId"
    ],
    "table": "TeamStageWork",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "ProductValidation": {
  "park": [
   "inviteId"
  ],
  "columns": {
   "id": "text",
   "workId": "text",
   "kind": "enum",
   "inviteId": "text",
   "lecturerId": "text",
   "percent": "num2",
   "category": "enum",
   "hasHazard": "bool",
   "hazardNote": "text",
   "hazardResolvedAt": "date",
   "submittedAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "inviteId"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "inviteId"
    ],
    "table": "TeacherInvite",
    "refs": [
     "id"
    ],
    "onDelete": "null"
   },
   {
    "columns": [
     "lecturerId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "null"
   },
   {
    "columns": [
     "workId"
    ],
    "table": "TeamStageWork",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "ValidationAspect": {
  "park": [
   "order"
  ],
  "columns": {
   "id": "text",
   "order": "int",
   "name": "text",
   "description": "text"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "order"
    ],
    "where": null
   }
  ],
  "parents": []
 },
 "ProductValidationScore": {
  "park": [],
  "columns": {
   "validationId": "text",
   "aspectId": "text",
   "score": "int",
   "suggestion": "text"
  },
  "pk": [
   "validationId",
   "aspectId"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "aspectId"
    ],
    "table": "ValidationAspect",
    "refs": [
     "id"
    ],
    "onDelete": "restrict"
   },
   {
    "columns": [
     "validationId"
    ],
    "table": "ProductValidation",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "QuestionOption": {
  "park": [
   "questionId"
  ],
  "columns": {
   "id": "text",
   "questionId": "text",
   "order": "int",
   "label": "text",
   "isCorrect": "bool",
   "feedback": "text"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "questionId",
     "order"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "questionId"
    ],
    "table": "Question",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "QuestionProgress": {
  "park": [],
  "columns": {
   "userId": "text",
   "questionId": "text",
   "attempts": "int",
   "status": "enum",
   "resolvedAt": "date"
  },
  "pk": [
   "userId",
   "questionId"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "questionId"
    ],
    "table": "Question",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "userId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "QuizAttempt": {
  "park": [
   "userId"
  ],
  "columns": {
   "id": "text",
   "userId": "text",
   "questionId": "text",
   "optionId": "text",
   "attemptNo": "int",
   "isCorrect": "bool",
   "createdAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "userId",
     "questionId",
     "attemptNo"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "optionId"
    ],
    "table": "QuestionOption",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "questionId"
    ],
    "table": "Question",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "userId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "Reading": {
  "park": [],
  "columns": {
   "id": "text",
   "unitId": "text",
   "title": "text",
   "body": "text",
   "discussionQuestion": "text",
   "references": "text"
  },
  "pk": [
   "id"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "unitId"
    ],
    "table": "Unit",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "ReadingMark": {
  "park": [],
  "columns": {
   "userId": "text",
   "readingId": "text",
   "readAt": "date"
  },
  "pk": [
   "userId",
   "readingId"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "readingId"
    ],
    "table": "Reading",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "userId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "ReminderJob": {
  "park": [
   "dedupeKey"
  ],
  "columns": {
   "id": "text",
   "userId": "text",
   "meetingId": "text",
   "origin": "enum",
   "dedupeKey": "text",
   "scheduledFor": "date",
   "message": "text",
   "status": "enum",
   "tries": "int",
   "lastError": "text",
   "sentAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "dedupeKey"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "meetingId"
    ],
    "table": "Meeting",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "userId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "RevisionEntry": {
  "park": [],
  "columns": {
   "id": "text",
   "workId": "text",
   "source": "enum",
   "feedback": "text",
   "decision": "text",
   "reason": "text",
   "createdAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "workId"
    ],
    "table": "TeamStageWork",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "SegmentWatch": {
  "park": [],
  "columns": {
   "userId": "text",
   "segmentId": "text",
   "maxWatchedSec": "int",
   "completedAt": "date"
  },
  "pk": [
   "userId",
   "segmentId"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "segmentId"
    ],
    "table": "VideoSegment",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "userId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "ServiceSetting": {
  "park": [],
  "columns": {
   "key": "text",
   "value": "text",
   "updatedAt": "date"
  },
  "pk": [
   "key"
  ],
  "uniques": [],
  "parents": []
 },
 "ServiceSettingLog": {
  "park": [],
  "columns": {
   "id": "text",
   "actor": "text",
   "action": "text",
   "keys": "list",
   "createdAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [],
  "parents": []
 },
 "Session": {
  "park": [],
  "columns": {
   "sessionToken": "text",
   "userId": "text",
   "expires": "date"
  },
  "pk": [
   "sessionToken"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "userId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "SkillIndicator": {
  "park": [
   "order"
  ],
  "columns": {
   "id": "text",
   "skillKey": "enum",
   "order": "int",
   "name": "text",
   "description": "text"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "skillKey",
     "order"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "skillKey"
    ],
    "table": "Skill",
    "refs": [
     "key"
    ],
    "onDelete": "restrict"
   }
  ]
 },
 "SkillLevel": {
  "park": [],
  "columns": {
   "skillKey": "enum",
   "score": "int",
   "label": "text",
   "descriptor": "text"
  },
  "pk": [
   "skillKey",
   "score"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "skillKey"
    ],
    "table": "Skill",
    "refs": [
     "key"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "SkillScore": {
  "park": [
   "stageId"
  ],
  "columns": {
   "id": "text",
   "studentId": "text",
   "stageId": "text",
   "indicatorId": "text",
   "assessorId": "text",
   "source": "enum",
   "score": "int",
   "createdAt": "date",
   "updatedAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "studentId",
     "stageId",
     "indicatorId",
     "assessorId",
     "source"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "assessorId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "indicatorId"
    ],
    "table": "SkillIndicator",
    "refs": [
     "id"
    ],
    "onDelete": "restrict"
   },
   {
    "columns": [
     "stageId"
    ],
    "table": "Stage",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "studentId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "SkillStageFocus": {
  "park": [],
  "columns": {
   "skillKey": "enum",
   "stageNumber": "int",
   "performance": "text",
   "evidence": "text"
  },
  "pk": [
   "skillKey",
   "stageNumber"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "skillKey"
    ],
    "table": "Skill",
    "refs": [
     "key"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "SkillStageResult": {
  "park": [],
  "columns": {
   "studentId": "text",
   "stageId": "text",
   "skillKey": "enum",
   "lecturerAvg": "num2",
   "peerAvg": "num2",
   "selfAvg": "num2",
   "finalScore": "num2",
   "peerCount": "int",
   "status": "enum",
   "metTarget": "bool",
   "finalizedById": "text",
   "finalizedAt": "date",
   "updatedAt": "date"
  },
  "pk": [
   "studentId",
   "stageId",
   "skillKey"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "finalizedById"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "null"
   },
   {
    "columns": [
     "skillKey"
    ],
    "table": "Skill",
    "refs": [
     "key"
    ],
    "onDelete": "restrict"
   },
   {
    "columns": [
     "stageId"
    ],
    "table": "Stage",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "studentId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "StageEvaluation": {
  "park": [
   "workId"
  ],
  "columns": {
   "id": "text",
   "workId": "text",
   "round": "int",
   "evaluatorId": "text",
   "percent": "int",
   "hasScoreOne": "bool",
   "passed": "bool",
   "note": "text",
   "decidedAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "workId",
     "round"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "evaluatorId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "null"
   },
   {
    "columns": [
     "workId"
    ],
    "table": "TeamStageWork",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "StageIndicator": {
  "park": [
   "stageNumber"
  ],
  "columns": {
   "id": "text",
   "stageNumber": "int",
   "order": "int",
   "name": "text",
   "evidence": "text",
   "criterion": "text",
   "assessor": "text"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "stageNumber",
     "order"
    ],
    "where": null
   }
  ],
  "parents": []
 },
 "StageEvaluationScore": {
  "park": [],
  "columns": {
   "evaluationId": "text",
   "indicatorId": "text",
   "score": "int"
  },
  "pk": [
   "evaluationId",
   "indicatorId"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "evaluationId"
    ],
    "table": "StageEvaluation",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "indicatorId"
    ],
    "table": "StageIndicator",
    "refs": [
     "id"
    ],
    "onDelete": "restrict"
   }
  ]
 },
 "Story": {
  "park": [],
  "columns": {
   "id": "text",
   "name": "text",
   "institution": "text",
   "email": "text",
   "role": "text",
   "context": "text",
   "body": "text",
   "attachmentKey": "text",
   "attachmentName": "text",
   "attachmentSize": "int",
   "status": "enum",
   "moderationNote": "text",
   "moderatedById": "text",
   "moderatedAt": "date",
   "isDemoSandbox": "bool",
   "createdAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "moderatedById"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "null"
   }
  ]
 },
 "SyntaxPhase": {
  "park": [],
  "columns": {
   "number": "int",
   "name": "text",
   "moment": "enum",
   "duration": "text",
   "lecturerRole": "text",
   "studentRole": "text",
   "technology": "text",
   "skills": "list"
  },
  "pk": [
   "number"
  ],
  "uniques": [],
  "parents": []
 },
 "TeamMembership": {
  "park": [
   "teamId"
  ],
  "columns": {
   "id": "text",
   "teamId": "text",
   "userId": "text",
   "duty": "text",
   "joinedAt": "date",
   "leftAt": "date",
   "movedById": "text",
   "moveNote": "text"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "teamId",
     "userId"
    ],
    "where": "(\"leftAt\" IS NULL)"
   }
  ],
  "parents": [
   {
    "columns": [
     "teamId"
    ],
    "table": "Team",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "userId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "TeamTask": {
  "park": [],
  "columns": {
   "id": "text",
   "teamId": "text",
   "stageId": "text",
   "title": "text",
   "assigneeId": "text",
   "doneAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "assigneeId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "null"
   },
   {
    "columns": [
     "stageId"
    ],
    "table": "Stage",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "teamId"
    ],
    "table": "Team",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "UasPortfolio": {
  "park": [
   "classId"
  ],
  "columns": {
   "id": "text",
   "classId": "text",
   "studentId": "text",
   "reflection": "text",
   "externalUrl": "text",
   "submittedAt": "date",
   "reopenedAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "classId",
     "studentId"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "classId"
    ],
    "table": "Classroom",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "studentId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "UasPortfolioItem": {
  "park": [
   "portfolioId"
  ],
  "columns": {
   "id": "text",
   "portfolioId": "text",
   "order": "int",
   "title": "text",
   "note": "text",
   "isComplete": "bool"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "portfolioId",
     "order"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "portfolioId"
    ],
    "table": "UasPortfolio",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "UnitReadiness": {
  "park": [],
  "columns": {
   "userId": "text",
   "unitId": "text",
   "isReady": "bool",
   "readyAt": "date",
   "reinforcementSegments": "ints",
   "closingNeedsGuidance": "bool"
  },
  "pk": [
   "userId",
   "unitId"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "unitId"
    ],
    "table": "Unit",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "userId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "VerificationToken": {
  "park": [],
  "columns": {
   "identifier": "text",
   "token": "text",
   "expires": "date"
  },
  "pk": [
   "identifier",
   "token"
  ],
  "uniques": [],
  "parents": []
 },
 "WorkEditLog": {
  "park": [],
  "columns": {
   "id": "text",
   "workId": "text",
   "userId": "text",
   "field": "text",
   "before": "text",
   "after": "text",
   "createdAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "userId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "null"
   },
   {
    "columns": [
     "workId"
    ],
    "table": "TeamStageWork",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "WorkFile": {
  "park": [
   "objectKey"
  ],
  "columns": {
   "id": "text",
   "workId": "text",
   "uploaderId": "text",
   "objectKey": "text",
   "uploadId": "text",
   "fileName": "text",
   "contentType": "text",
   "sizeBytes": "int",
   "partSize": "int",
   "status": "enum",
   "createdAt": "date",
   "completedAt": "date"
  },
  "pk": [
   "id"
  ],
  "uniques": [
   {
    "columns": [
     "objectKey"
    ],
    "where": null
   }
  ],
  "parents": [
   {
    "columns": [
     "uploaderId"
    ],
    "table": "User",
    "refs": [
     "id"
    ],
    "onDelete": "null"
   },
   {
    "columns": [
     "workId"
    ],
    "table": "TeamStageWork",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   }
  ]
 },
 "_MeetingActivityToSyntaxPhase": {
  "park": [],
  "columns": {
   "A": "text",
   "B": "int"
  },
  "pk": [
   "A",
   "B"
  ],
  "uniques": [],
  "parents": [
   {
    "columns": [
     "A"
    ],
    "table": "MeetingActivity",
    "refs": [
     "id"
    ],
    "onDelete": "cascade"
   },
   {
    "columns": [
     "B"
    ],
    "table": "SyntaxPhase",
    "refs": [
     "number"
    ],
    "onDelete": "cascade"
   }
  ]
 }
};
