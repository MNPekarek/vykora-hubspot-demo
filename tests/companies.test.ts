import { describe, expect, it } from "vitest";
import { companyDomainFromEmail } from "@/lib/hubspot/companies";
import { submissionSchema } from "@/lib/form/schema";

describe("companyDomainFromEmail", () => {
  it.each([
    ["ada@acme.io", "acme.io"],
    ["Ada@ACME.io ", "acme.io"],
    ["ada@www.acme.io", "acme.io"],
    ["ada@mail.acme.co.uk", "mail.acme.co.uk"],
  ])("%s -> %s", (email, domain) => {
    expect(companyDomainFromEmail(email)).toBe(domain);
  });

  it.each(["ada@gmail.com", "ada@hotmail.com.ar", "ada@outlook.com", "ada@icloud.com", "not-an-email", "a@localhost"])(
    "%s -> null",
    (email) => {
      expect(companyDomainFromEmail(email)).toBeNull();
    },
  );
});

describe("submissionSchema (server-side re-validation)", () => {
  const valid = {
    submissionId: "6f1c1f3e-8f7a-4f55-9c3e-2b1d0f6a9a11",
    contact: { firstName: "Ada", lastName: "Lovelace", email: "  ADA@Acme.io ", company: "", phone: "" },
    location: { state: "Texas", city: "Austin" },
    service: { serviceId: "web", timeline: "asap" },
  };

  it("normalizes the email", () => {
    expect(submissionSchema.parse(valid).contact.email).toBe("ada@acme.io");
  });

  it("rejects an unknown service or a forged submission id", () => {
    expect(submissionSchema.safeParse({ ...valid, service: { ...valid.service, serviceId: "free-money" } }).success).toBe(false);
    expect(submissionSchema.safeParse({ ...valid, submissionId: "1" }).success).toBe(false);
  });
});
