-- CreateTable
CREATE TABLE "UnifyThread" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT 'New chat',
    "model" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "UnifyMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "threadId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "toolCallsJson" TEXT,
    "toolCallId" TEXT,
    "toolName" TEXT,
    "uiCardsJson" TEXT,
    "model" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UnifyMessage_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "UnifyThread" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "UnifyPendingAction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "threadId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "toolName" TEXT NOT NULL,
    "argsJson" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "previewJson" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "resultJson" TEXT,
    "error" TEXT,
    "expiresAt" DATETIME NOT NULL,
    "resolvedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UnifyPendingAction_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "UnifyThread" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "UnifyThread_workspaceId_userId_updatedAt_idx" ON "UnifyThread"("workspaceId", "userId", "updatedAt");

-- CreateIndex
CREATE INDEX "UnifyMessage_threadId_createdAt_idx" ON "UnifyMessage"("threadId", "createdAt");

-- CreateIndex
CREATE INDEX "UnifyPendingAction_threadId_idx" ON "UnifyPendingAction"("threadId");

-- CreateIndex
CREATE INDEX "UnifyPendingAction_workspaceId_status_idx" ON "UnifyPendingAction"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "UnifyPendingAction_expiresAt_idx" ON "UnifyPendingAction"("expiresAt");

