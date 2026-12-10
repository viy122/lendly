// Manual tests run by the tester on the hosted site on November 7, 2026, for the cases the
// automated hosted run could not cover. Screenshots (full screen, taskbar clock visible) are in
// artifacts-hosted-full/manual/.
const shot = (file, caption) => [`manual/${file}`, caption];

module.exports = [
  {
    id: 'MT-10', area: 'Registration', req: 'FR-01, FR-02 (ST-01, ST-02)', title: 'Registration with a Gmail address sends the email confirmation link',
    steps: '1. Log out › Register with a Gmail the tester can open. 2. Submit "Create my free account". 3. Log in and check the Gmail inbox (and Spam) for the confirmation email.',
    expected: 'Account created and a confirmation email arrives with a working link.',
    actual: 'Submitting the form showed "500 | SERVER ERROR" (8:58 PM). The account was created anyway: logging in leads to "Verify your email". No confirmation email arrived in the inbox (checked at 9:00 PM), so the account cannot be verified. See H-03.',
    result: 'FAIL', at: 'Nov 7, 2026 8:57–9:00 PM',
    screenshots: [
      shot('MT-10-1-form.png', 'Registration form filled with a Gmail address'),
      shot('MT-10-2-500.png', 'Result: 500 Server Error after "Create my free account"'),
      shot('MT-10-3-verify.png', 'Account exists but waits for email verification'),
      shot('MT-10-4-inbox.png', 'No confirmation email in the Gmail inbox'),
    ],
  },
  {
    id: 'MT-11', area: 'Password reset', req: 'FR-04, FR-57 (IT-29)', title: 'Password reset sends a six-digit code by email',
    steps: '1. Log out › Forgot password. 2. Enter the Gmail address. 3. Check the inbox for the code.',
    expected: 'An email with the six-digit reset code arrives.',
    actual: 'No reset email arrived (reported by the tester; same email problem as MT-10, no separate screenshot was taken).',
    result: 'FAIL', at: 'Nov 7, 2026 ~9:00 PM', screenshots: [],
  },
  {
    id: 'MT-12', area: 'ID review form', req: 'FR-58 (UT-07)', title: 'ID review form requires consent and the ID photos before submitting',
    steps: '1. Sign in with Google (new member, no approved ID) › Renter. 2. Open ID review. 3. Try to choose photos and submit without consent.',
    expected: 'Photos and submission are blocked until consent is given; submission without photos is blocked.',
    actual: 'Without consent the photo inputs and the selfie camera are disabled ("Accept the consent above before choosing photos"). With consent ticked and no photos, Submit for review is blocked by the browser: "Please select a file." on the National ID front; nothing is submitted.',
    result: 'PASS', at: 'Nov 7, 2026 9:07 PM and 10:05 PM',
    screenshots: [shot('OBS-google-error.png', 'Observation (D-07): the first Google sign-in attempt failed at 9:05 PM; the next one worked'), shot('MT-12-1-form.png', 'Photo inputs disabled until consent is ticked'), shot('MT-12-2-no-photos.png', 'Consent ticked, no photos: submit blocked ("Please select a file.")')],
  },
  {
    id: 'MT-13', area: 'Listing (ID gate)', req: 'FR-61 (IT-32)', title: 'A member without an approved ID cannot publish a listing',
    steps: '1. Same member › Switch to owner › New listing. 2. Fill all 5 steps (item, photos, pricing, location). 3. Publish Listing.',
    expected: 'Publishing is refused: "Complete your ID review before creating or publishing a listing."',
    actual: 'Publishing was refused with exactly that message; the listing was not created.',
    result: 'PASS', at: 'Nov 7, 2026 9:15 PM',
    screenshots: [shot('MT-13-1-review.png', 'Review step before publishing'), shot('MT-13-2-blocked.png', 'Publish refused: ID review required')],
  },
  {
    id: 'MT-14', area: 'ID review (admin)', req: 'FR-60 (IT-33)', title: 'Admin rejects an ID submission with a reason; the member sees it',
    steps: '1. Member submits ID photos and a selfie. 2. Admin › ID Reviews › reject with a reason. 3. Member opens ID review.',
    expected: 'The member sees the rejection reason.',
    actual: 'Could not be done: the ID submission itself fails on the hosted site (MT-15), so there was no submission to review.',
    result: 'BLOCKED', at: 'Nov 7, 2026 9:30 PM', screenshots: [],
  },
  {
    id: 'MT-15', area: 'ID submission', req: 'FR-59, FR-60, FR-61 (MT-02a, ST-03)', title: 'A clear National ID and selfie are accepted for admin review and approved',
    steps: '1. Member ticks consent, uploads a National ID front and a selfie, submits. 2. Admin reviews the similarity score and approves.',
    expected: 'Submission accepted with a similarity score for the admin; approval unlocks renting and listing.',
    actual: 'Submission refused: "Face comparison is temporarily unavailable. Please try again later or contact support." The face-comparison program is not available on the hosted server, so no new member can submit an ID. See H-04.',
    result: 'FAIL', at: 'Nov 7, 2026 9:30 PM',
    screenshots: [shot('MT-15-1-face-unavailable.png', 'ID submission refused: face comparison unavailable')],
  },
  {
    id: 'MT-16', area: 'Rental requests', req: 'FR-12 (IT-06)', title: 'Approving one request auto-declines an overlapping request from another renter',
    steps: '1. Renter A and renter B request the same item for overlapping dates. 2. Owner sends A\'s request for agreement. 3. B checks the request.',
    expected: 'B\'s request shows "These dates were booked by another renter."',
    actual: 'Only half could be done: Gabriel\'s request was sent (Demo Item 202, Nov 11–13). There is no second ID-approved renter: the new member cannot be approved (MT-15) and new email registrations cannot be verified (MT-10).',
    result: 'BLOCKED', at: 'Nov 7, 2026 9:28 PM',
    screenshots: [shot('MT-16-1-gabriel-request.png', 'First renter\'s request sent; no second verified renter available')],
  },
  {
    id: 'MT-17', area: 'Waitlist', req: 'FR-70 (IT-37, IT-56)', title: 'A second renter joins the waitlist for booked dates',
    steps: 'Needs the booking from MT-16 and a second ID-approved renter.',
    expected: '"Joined the waitlist".', actual: 'Not possible for the same reason as MT-16.',
    result: 'BLOCKED', at: '—', screenshots: [],
  },
  {
    id: 'MT-18', area: 'Waitlist', req: 'FR-71 (IT-59)', title: 'Freed dates send one waitlist alert',
    steps: 'Needs MT-17.', expected: '"Your waitlisted dates are available".', actual: 'Not possible for the same reason as MT-16.',
    result: 'BLOCKED', at: '—', screenshots: [],
  },
  {
    id: 'MT-19', area: 'Profile', req: 'FR-62, FR-38 (IT-34)', title: 'Changing the profile name clears an approved ID',
    steps: '1. Member › Profile › change the name › Save. 2. Open ID review.',
    expected: 'The ID approval is removed and ID review is required again.',
    actual: 'The name change saved ("Changes saved"; Andre Cachola → Pogi Cachola) and the ID review page shows the new name. But the member never had an approved ID (MT-15), so clearing an approval could not be observed.',
    result: 'BLOCKED', at: 'Nov 7, 2026 9:34–9:37 PM',
    screenshots: [shot('MT-19-1-before.png', 'Before: "Identity not verified"'), shot('MT-19-2-renamed.png', 'Name changed and saved')],
  },
  {
    id: 'MT-20', area: 'Admin: suspension', req: 'FR-26 (IT-28)', title: 'Admin suspends an account and that user can no longer log in',
    steps: '1. Admin › Dashboard › Users › Suspend the Google member › confirm. 2. Member tries to sign in with Google.',
    expected: 'Status Suspended; sign-in refused with "Your account has been suspended."',
    actual: 'Suspension worked (confirmation dialog, status Suspended, Reactivate offered) and the member could not sign in. But the message was "Google sign-in could not be completed. Please try again or use your password." instead of the suspension notice. See H-05.',
    result: 'FAIL', at: 'Nov 7, 2026 9:40–9:41 PM',
    screenshots: [
      shot('MT-20-1-confirm.png', 'Admin confirms the suspension'),
      shot('MT-20-2-suspended.png', 'Status: Suspended'),
      shot('MT-20-3-login.png', 'Google sign-in refused with a generic message'),
    ],
  },
  {
    id: 'MT-21', area: 'Account closure', req: 'FR-88 (IT-64)', title: 'A member with nothing outstanding can close the account',
    steps: '1. Google-only member › Profile › Delete account. 2. Confirm.',
    expected: 'Account closed; the member can no longer log in.',
    actual: 'The confirmation asks for a Lendly password. A Google-only member has none; the page says to set one through "Forgot password?", but that needs the reset email, which does not arrive (MT-11). Result: "The password is incorrect." and the account cannot be closed.',
    result: 'FAIL', at: 'Nov 7, 2026 9:42 PM',
    screenshots: [shot('MT-21-1-profile.png', 'Delete account section'), shot('MT-21-2-password.png', 'Deletion needs a password a Google-only member does not have')],
  },
];
