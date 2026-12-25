import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { ErrorSummary } from "./ErrorSummary";

describe("ErrorSummary", () => {
  it("renders nothing when there are no errors", () => {
    const { container } = render(<ErrorSummary errors={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("lists each error message", () => {
    render(
      <ErrorSummary
        errors={[
          { field: "email", message: "Enter a valid email address." },
          { field: "password", message: "Enter your password." },
        ]}
      />,
    );
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Enter your password.")).toBeInTheDocument();
  });

  it("is focusable via ref for post-submit focus management", () => {
    const ref = createRef<HTMLDivElement>();
    render(<ErrorSummary ref={ref} errors={[{ field: "email", message: "Required" }]} />);
    expect(ref.current).not.toBeNull();
    expect(ref.current).toHaveAttribute("tabindex", "-1");
    expect(ref.current).toHaveAttribute("role", "alert");
  });

  it("moves focus to the field when an item is clicked", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <ErrorSummary errors={[{ field: "email", message: "Enter a valid email." }]} />
        <input id="email" aria-label="Email" />
      </div>,
    );
    await user.click(screen.getByText("Enter a valid email."));
    expect(screen.getByLabelText("Email")).toHaveFocus();
  });
});
