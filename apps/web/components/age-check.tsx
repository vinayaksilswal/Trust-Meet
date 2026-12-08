"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Field, Notice } from "@conviya/ui";
import { z } from "zod";
import { api, errorMessage, useAccount } from "@/lib/client";

/** The 18+ date-of-birth check. Shown on the account page and wherever a first call or purchase needs it. */
export function AgeCheck() {
  const account = useAccount();
  const client = useQueryClient();
  const age = useMutation({
    mutationFn: (birthDate: string) => api("/eligibility", z.object({ eligible: z.boolean() }), { birth_date: birthDate }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["account"] }),
  });
  const profile = account.data;
  if (!profile) return null;
  return <>
    {profile.eligible ? <Notice>18+ age check complete.</Notice> :
      (profile.age_check_underage || age.data?.eligible === false) ? <Notice error>This account does not meet the 18+ age requirement.</Notice> :
      profile.age_check_available ? <form className="form-stack age-check" onSubmit={event => {
        event.preventDefault();
        age.mutate(String(new FormData(event.currentTarget).get("birth_date")));
      }}>
        <p>Enter your date of birth to confirm you are at least 18. Trust Meet stores only the result, never the date.</p>
        <Field label="Date of birth" name="birth_date" type="date" required />
        <button className="button button-primary" disabled={age.isPending}>{age.isPending ? "Checking…" : "Confirm and continue"}</button>
      </form> : <Notice>The age check is currently unavailable.</Notice>}
    {age.isError && <Notice error>{errorMessage(age.error)}</Notice>}
  </>;
}
