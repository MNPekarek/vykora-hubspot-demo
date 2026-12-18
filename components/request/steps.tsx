"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { services, timelines, US_STATES } from "@/lib/form/config";
import { contactStep, locationStep, serviceStep, type ContactStep, type LocationStep, type ServiceStep } from "@/lib/form/schema";
import { useRequestStore } from "@/lib/form/store";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";

function Nav({ onBack, next = "Continue" }: { onBack?: () => void; next?: string }) {
  return (
    <div className="flex justify-between pt-2">
      {onBack ? (
        <Button type="button" variant="ghost" onClick={onBack}>
          Back
        </Button>
      ) : (
        <span />
      )}
      <Button type="submit">{next}</Button>
    </div>
  );
}

const err = (id: string, message?: string) =>
  message ? { "aria-invalid": true, "aria-describedby": `${id}-error` } : {};

export function ContactForm() {
  const { contact, saveContact, goTo } = useRequestStore();
  const { register, handleSubmit, formState: { errors } } = useForm<ContactStep>({
    resolver: zodResolver(contactStep),
    defaultValues: { firstName: "", lastName: "", email: "", company: "", phone: "", ...contact },
  });

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={handleSubmit((v) => {
        saveContact(v);
        goTo(1);
      })}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="First name" htmlFor="firstName" error={errors.firstName?.message}>
          <Input id="firstName" autoComplete="given-name" {...register("firstName")} {...err("firstName", errors.firstName?.message)} />
        </Field>
        <Field label="Last name" htmlFor="lastName" error={errors.lastName?.message}>
          <Input id="lastName" autoComplete="family-name" {...register("lastName")} {...err("lastName", errors.lastName?.message)} />
        </Field>
      </div>
      <Field label="Work email" htmlFor="email" error={errors.email?.message} hint="(we use it to find your company)">
        <Input id="email" type="email" autoComplete="email" {...register("email")} {...err("email", errors.email?.message)} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Company" htmlFor="company" hint="(optional)" error={errors.company?.message}>
          <Input id="company" autoComplete="organization" {...register("company")} />
        </Field>
        <Field label="Phone" htmlFor="phone" hint="(optional)" error={errors.phone?.message}>
          <Input id="phone" type="tel" autoComplete="tel" {...register("phone")} {...err("phone", errors.phone?.message)} />
        </Field>
      </div>
      <Nav />
    </form>
  );
}

export function LocationForm() {
  const { location, saveLocation, goTo } = useRequestStore();
  const { register, handleSubmit, getValues, formState: { errors } } = useForm<LocationStep>({
    resolver: zodResolver(locationStep),
    defaultValues: { city: "", ...location },
  });

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={handleSubmit((v) => {
        saveLocation(v);
        goTo(2);
      })}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="State" htmlFor="state" error={errors.state?.message}>
          <Select id="state" defaultValue={location.state ?? ""} {...register("state")} {...err("state", errors.state?.message)}>
            <option value="" disabled>
              Choose a state
            </option>
            {US_STATES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </Field>
        <Field label="City" htmlFor="city" error={errors.city?.message}>
          <Input id="city" autoComplete="address-level2" {...register("city")} {...err("city", errors.city?.message)} />
        </Field>
      </div>
      <Nav
        onBack={() => {
          saveLocation(getValues()); // keep partial answers when going back
          goTo(0);
        }}
      />
    </form>
  );
}

export function ServiceForm() {
  const { service, saveService, goTo } = useRequestStore();
  const { register, handleSubmit, getValues, formState: { errors } } = useForm<ServiceStep>({
    resolver: zodResolver(serviceStep),
    defaultValues: { message: "", ...service },
  });

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={handleSubmit((v) => {
        saveService(v);
        goTo(3);
      })}
    >
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">What do you need?</legend>
        {services.map((s) => (
          <label
            key={s.id}
            className="flex cursor-pointer gap-3 rounded-md border border-border bg-surface p-3 has-checked:border-accent has-checked:ring-2 has-checked:ring-accent/20"
          >
            <input type="radio" value={s.id} className="mt-1 accent-(--accent)" {...register("serviceId")} />
            <span>
              <span className="block text-sm font-medium">{s.label}</span>
              <span className="block text-xs text-muted">{s.description}</span>
            </span>
          </label>
        ))}
        {errors.serviceId && <p role="alert" className="text-xs text-danger">{errors.serviceId.message}</p>}
      </fieldset>

      <Field label="Timeline" htmlFor="timeline" error={errors.timeline?.message}>
        <Select id="timeline" defaultValue={service.timeline ?? ""} {...register("timeline")} {...err("timeline", errors.timeline?.message)}>
          <option value="" disabled>
            When would you like to start?
          </option>
          {timelines.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="Anything else?" htmlFor="message" hint="(optional)" error={errors.message?.message}>
        <Textarea id="message" {...register("message")} />
      </Field>

      <Nav
        onBack={() => {
          saveService(getValues());
          goTo(1);
        }}
        next="Review"
      />
    </form>
  );
}
