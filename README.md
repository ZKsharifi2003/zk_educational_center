This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Supabase setup

The app uses Supabase (PostgreSQL) for localized dictionaries, services, destinations, public contact details, and visitor enquiries. It uses bundled dictionaries when the database is not configured or is temporarily unavailable.

1. Create a Supabase project and copy `.env.example` to `.env.local`. Set the Supabase URL and publishable key. Server features accept either the `SUPABASE_` or `NEXT_PUBLIC_SUPABASE_` names; browser document uploads require the `NEXT_PUBLIC_` pair. Set both pairs to the same project when using uploads, and set `NEXT_PUBLIC_SITE_URL` to the site origin.
2. Run all three SQL migrations in timestamp order in the Supabase SQL Editor: `20261214000000_initial_schema.sql`, `20261214000100_staff_cms.sql`, then `20261214000200_student_portal.sql`.
3. Add `SUPABASE_SECRET_KEY` to `.env.local` temporarily and run `npm run db:seed` to import the current English, Dari, and Pashto website content, services, and destinations. The secret key is used only by the local seed script; never add it to client code or commit it.
4. In Supabase Studio, enter the school's phone, email, WhatsApp number, and translated address in `contact_details` with `id = 1`; set `is_published` to `true` when ready to show them publicly.

The migrations enable Row Level Security for the site content, staff tools, student profiles, applications, and document metadata. The private `student-documents` Storage bucket accepts only PDF/JPG/PNG files up to 10 MB. Student uploads are scoped to that student's own application folders, and download links are short-lived.

Enable Supabase email/password sign-in and email confirmation for student registration. Set the Supabase Auth Site URL and allow the callback path `/auth/callback` for your local and production site origins. Student accounts receive a profile automatically, can reset their passwords, and can open the portal at `/<language>/portal`.

Visitors can read published site content and submit enquiries, but the public app cannot read enquiries or edit website content. New student accounts do not receive staff rights. To grant staff access, create or invite their account in Supabase Authentication, then add it to the staff allowlist in the SQL Editor:

```sql
insert into public.staff_members (user_id, role)
select id, 'admin'
from auth.users
where email = 'staff@example.org';
```

Use role `editor` for content editors. Staff sign in at `/<language>/admin` and review student applications at `/<language>/admin/applications`. Review enquiries and manage staff in Supabase Studio. Keep the Supabase secret key on trusted server-side tooling only.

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
