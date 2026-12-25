import { render, screen } from "@testing-library/react";
import { StatusBadge } from "./StatusBadge";

describe("StatusBadge", () => {
  it("renders visible text (never colour alone)", () => {
    render(<StatusBadge tone="pending">Waiting for resident</StatusBadge>);
    expect(screen.getByText("Waiting for resident")).toBeInTheDocument();
  });

  it("applies the correct tone class", () => {
    const { container } = render(<StatusBadge tone="danger">Rejected</StatusBadge>);
    const badge = container.firstChild as HTMLElement;
    expect(badge.className).toContain("danger");
  });

  it("renders an optional icon as decorative", () => {
    render(
      <StatusBadge tone="success" icon={<svg data-testid="icon" />}>
        Approved
      </StatusBadge>,
    );
    const icon = screen.getByTestId("icon");
    expect(icon.parentElement).toHaveAttribute("aria-hidden", "true");
  });

  it("defaults to neutral tone", () => {
    const { container } = render(<StatusBadge>Draft</StatusBadge>);
    expect((container.firstChild as HTMLElement).className).toContain("neutral");
  });
});
