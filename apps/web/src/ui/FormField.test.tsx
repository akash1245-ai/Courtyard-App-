import { render, screen } from "@testing-library/react";
import { FormField } from "./FormField";

describe("FormField", () => {
  it("associates the label with the control via htmlFor", () => {
    render(
      <FormField label="Full name" htmlFor="name">
        <input id="name" className="input" />
      </FormField>,
    );
    expect(screen.getByLabelText("Full name")).toBeInTheDocument();
  });

  it("wires hint and error through aria-describedby", () => {
    render(
      <FormField
        label="Email"
        htmlFor="email"
        hint="We will never share this."
        error="Enter a valid email."
      >
        {({ id, describedBy, invalid }) => (
          <input id={id} aria-describedby={describedBy} aria-invalid={invalid} />
        )}
      </FormField>,
    );
    const input = screen.getByLabelText("Email");
    const describedBy = input.getAttribute("aria-describedby") ?? "";
    expect(describedBy).toContain("hint");
    expect(describedBy).toContain("error");
    expect(input).toHaveAttribute("aria-invalid", "true");
  });

  it("renders the error with role=alert", () => {
    render(
      <FormField label="Email" htmlFor="email" error="Required">
        <input id="email" />
      </FormField>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Required");
  });

  it("shows an Optional marker when requested", () => {
    render(
      <FormField label="Phone" htmlFor="phone" optional>
        <input id="phone" />
      </FormField>,
    );
    expect(screen.getByText("Optional")).toBeInTheDocument();
  });
});
