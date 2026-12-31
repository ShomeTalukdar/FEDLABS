import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { OverviewContent } from "./overview-content";

const baseProps = {
  timeline: [
    {
      key: "2027-01-01",
      label: "Jan 1",
      shortDay: "Fri",
      isToday: true,
      postsCreated: 1,
      scheduledOrPublished: 0,
      teamActivity: 2,
      calendarEvents: 0,
    },
  ],
  platformProgress: [
    {
      platform: "X",
      totalPosts: 1,
      published: 0,
      scheduled: 0,
      connectedAccounts: 0,
    },
  ],
  memberProgress: [],
  recentPosts: [],
  upcomingPosts: [],
  connectedAccounts: [],
  recentActivity: [],
  userRole: "ADMIN",
  workspaceId: "ws_test",
};

describe("OverviewContent", () => {
  it("renders the unified 4-metric strip and Founder Launchpad instead of empty charts when total posts is 0", () => {
    render(
      <OverviewContent
        {...baseProps}
        stats={{
          total: 0,
          drafts: 0,
          pending: 0,
          approved: 0,
          scheduled: 0,
          published: 0,
          failed: 0,
        }}
      />
    );

    expect(screen.getByText("Drafts")).toBeInTheDocument();
    expect(screen.getByText("Pending review")).toBeInTheDocument();
    expect(screen.getByText("Scheduled")).toBeInTheDocument();
    expect(screen.getByText("Published")).toBeInTheDocument();
    expect(screen.getByText(/0 connected/i)).toBeInTheDocument();

    expect(screen.getByText("Your workspace is ready")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Start in Unify Chat/i })
    ).toHaveAttribute("href", "/chat");
    expect(
      screen.getByRole("link", { name: /Connect platforms/i })
    ).toHaveAttribute("href", "/dashboard/connections");

    // Empty 0% donut & bar charts must not render in empty workspace state
    expect(screen.queryByText(/Content Workflow Progress/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/14-Day Output/i)).not.toBeInTheDocument();
  });

  it("renders workflow charts and recent posts when workspace has active posts", () => {
    render(
      <OverviewContent
        {...baseProps}
        stats={{
          total: 2,
          drafts: 1,
          pending: 0,
          approved: 0,
          scheduled: 1,
          published: 0,
          failed: 0,
        }}
        recentPosts={[
          {
            id: "post_1",
            caption: "Shipping Unify v1 to founders today.",
            status: "DRAFT",
            platforms: '["X","LINKEDIN"]',
            createdAt: "2027-01-01T00:00:00.000Z",
            creator: {
              id: "u1",
              name: "Founder",
              email: "founder@fedlabs.dev",
              image: null,
            },
          },
        ]}
      />
    );

    expect(screen.queryByText("Your workspace is ready")).not.toBeInTheDocument();
    expect(screen.getByText(/Content Workflow Progress/i)).toBeInTheDocument();
    expect(screen.getByText(/14-Day Output/i)).toBeInTheDocument();
    expect(
      screen.getByText("Shipping Unify v1 to founders today.")
    ).toBeInTheDocument();
  });
});
