This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Supabase setup

The app uses Supabase (PostgreSQL) for localized dictionaries, services, destinations, public contact details, and visitor enquiries. It uses bundled dictionaries when the database is not configured or is temporarily unavailable.

1. Create a Supabase project and copy `.env.example` to `.env.local`. Set the Supabase URL and publishable key. Server features accept either the `SUPABASE_` or `NEXT_PUBLIC_SUPABASE_` names; browser document uploads require the `NEXT_PUBLIC_` pair. Set both pairs to the same project when using uploads, and set `NEXT_PUBLIC_SITE_URL` to the site origin.
2. Apply the three base SQL migrations in timestamp order: `20261214000000_initial_schema.sql`, `20261214000100_staff_cms.sql`, then `20261214000200_student_portal.sql`. Do not rerun them over an existing database; check Supabase migration history and the actual schema first.
3. Add `SUPABASE_SECRET_KEY` to `.env.local` temporarily and run `npm run db:seed` to import the current English, Dari, and Pashto website content, services, and destinations. The secret key is used only by the local seed script; never add it to client code or commit it.
4. In Supabase Studio, enter the school's phone, email, WhatsApp number, and translated address in `contact_details` with `id = 1`; set `is_published` to `true` when ready to show them publicly.
5. Establish the first administrator as described below, then apply `20261215000000_staff_permission_boundary.sql`. The permission migration checks its required tables and functions before making changes and refuses to continue if prerequisites are missing or staff rows exist without an administrator.

The migrations enable Row Level Security for the site content, staff tools, student profiles, applications, and document metadata. The private `student-documents` Storage bucket accepts only PDF/JPG/PNG files up to 10 MB. Student uploads are scoped to that student's own application folders, and download links are short-lived.

The staff permission boundary migration also revokes `TRUNCATE`, `TRIGGER`, and `REFERENCES` from `anon` and `authenticated` on `staff_members`, `profiles`, `student_applications`, `application_documents`, `application_events`, and `enquiries`. These privileges are not needed for normal registration, profile edits, application submission, document uploads, or CMS work; the migration leaves the required `SELECT`, `INSERT`, `UPDATE`, and `DELETE` grants to their existing workflow-specific policies and grants.

Enable Supabase email/password sign-in and email confirmation for student registration. Set the Supabase Auth Site URL and allow the callback path `/auth/callback` for your local and production site origins. Student accounts receive a profile automatically, can reset their passwords, and can open the portal at `/<language>/portal`.

Visitors can read published site content and submit enquiries, but the public app cannot read enquiries or edit website content. New student accounts do not receive staff rights.

### First administrator bootstrap

Create or invite the intended administrator in Supabase Authentication, verify their email, and copy the exact email address. Using the privileged Supabase SQL Editor (never a public app action), run this before the staff permission migration. It adds only that existing Auth user and will not silently promote an existing editor:

```sql
do $$
declare
  bootstrap_user_id uuid;
begin
  select id into bootstrap_user_id
  from auth.users
  where lower(email) = lower('staff@example.org');

  if bootstrap_user_id is null then
    raise exception 'Create the administrator in Supabase Authentication first.';
  end if;

  if exists (select 1 from public.staff_members where user_id = bootstrap_user_id) then
    if not exists (select 1 from public.staff_members where user_id = bootstrap_user_id and role = 'admin') then
      raise exception 'This user already has a staff role; review and promote them deliberately.';
    end if;
  else
    insert into public.staff_members (user_id, role) values (bootstrap_user_id, 'admin');
  end if;
end;
$$;
```

If `public.staff_members` is empty, this SQL is the safe bootstrap path. If staff rows already exist, inspect their assignments rather than inserting another account blindly; the migration requires at least one active admin. Never grant the admin role from browser code or student metadata.

After the first admin is active and the permission migration is applied, administrators can assign `editor` or `admin` access to existing accounts by email or Auth user ID at `/<language>/admin/staff`. Account creation/invitations still happen in Supabase Authentication; removing staff access never deletes the Auth account. Editors can manage public website content but cannot access enquiries, student records, application reviews, documents, or staff-role controls. Administrators can review applications at `/<language>/admin/applications` and manage enquiries in the content manager. Keep the Supabase secret key on trusted server-side tooling only.

### Permission verification

The permission regression script `supabase/tests/staff_permission_boundary.sql` uses a transaction and rolls back its fixture data. Run it only against a disposable/local Supabase database after all migrations. It needs a database-owner connection because it switches to the `postgres` role to verify the last-admin trigger. In PowerShell, for example:

```powershell
$env:DATABASE_URL = "postgresql://postgres:<local-db-password>@127.0.0.1:54322/postgres"
psql $env:DATABASE_URL -v ON_ERROR_STOP=1 -f supabase/tests/staff_permission_boundary.sql
```

The SQL regression checks admin/editor/student RLS behavior, role-escalation attempts, last-admin RLS and trigger protection, editor write access to translations/services/destinations/contact details, and student application/document metadata rules. A final `ROLLBACK` removes fixtures. Use a disposable local project only; do not point the command at production.

#### Verify private Storage access

The SQL regression does not create `storage.objects` rows. Directly inserting Storage metadata would bypass the Storage API and can depend on Supabase Storage's internal schema, so it is not a reliable end-to-end file access test. Before release, use a disposable local Supabase project and Storage API clients with separate authenticated sessions for an admin, editor, student A, and student B:

1. Create small harmless test files through the Storage API in the private `student-documents` bucket under `student-A-uid/application-A-id/phase1-check.pdf` and `student-B-uid/application-B-id/phase1-check.pdf`. Ensure each application belongs to the corresponding student.
2. Attempt `download()` as the editor for both paths; both must be denied. Attempt as the admin; both valid application files must be downloadable.
3. Attempt as student A; A's file must download and B's file must be denied. Also attempt an upload with a mismatched student/application folder and verify it is denied.
4. Delete the fixture files through the Storage API and fixture rows only in that disposable local project. Record the API result for every role.

Do not upload real student documents to test permissions. This API test verifies actual file access in addition to database metadata policies.

#### Recover from a partially applied migration

This repository documents applying SQL files through Supabase Studio and has no checked-in Supabase CLI configuration. Before applying or recovering, inspect the project's migration history and live policy/trigger definitions using read-only catalog queries. Do not rerun the three base migrations, reset the project, or drop policies/data to make the migration pass.

The staff permission migration is designed to be rerun after a partial application: it checks required tables/functions before DDL, uses `CREATE OR REPLACE` and named policy drop/create, and only accepts an existing `protect_last_staff_admin` trigger if it points to the expected function. Apply the complete script as one reviewed SQL Editor operation. If it fails, retain the error output, inspect which expected policies/functions/trigger exist, compare them with the migration, and correct the missing prerequisite or prepare a reviewed forward-only recovery script. Do not delete data or replace an unknown trigger/policy blindly. Rerun the full regression SQL and Storage API matrix on a disposable local project before scheduling the live change.

The enquiry form posts to `/api/enquiries`; submissions are saved only after the migration is applied and the app's Supabase environment variables are set.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
