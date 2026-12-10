// Manual tests on the live site (https://lendly.live). Same cases as the earlier manual round
// (MT-10 to MT-21); steps and expected results are reused, results are filled in after the tester
// runs them on lendly.live. Screenshots go in artifacts-hosted-full/manual-live/.
const previous = require('./manual-hosted.cjs');

// Results of the retest on lendly.live, by test ID: { result, at, actual, screenshots: [[file, caption]] }.
const RESULTS = {
  'MT-10': {
    result: 'PASS', at: 'Nov 29, 2026 5:00–5:11 PM',
    actual: 'Re-tested after the November 29 changes. A new email account ("Test Drei") was registered, the verification email arrived in the tester’s inbox, and after verifying, the account reached the ID review page and submitted an ID (MT-15). H-03 is fixed. (November 24: "We could not send your verification email.")',
    screenshots: [
      ['MT-15-2-submitted.png', 'The newly registered, email-verified account reached ID review and submitted an ID'],
      ['MT-10-verify-email-error.png', 'Before the fix (November 24): the verification email could not be sent'],
    ],
  },
  'MT-11': {
    result: 'PASS', at: 'Nov 29, 2026',
    actual: 'Re-tested after the November 29 changes. Forgot password sent a reset code, the email arrived, the password was reset, and the member signed in with the new password. H-03 is fixed. The email’s sender name shows "${APP_NAME}" instead of Lendly (observation O-05). (November 24: "We could not send the email.")',
    screenshots: [
      ['MT-11-1-reset-code-sent.png', 'Forgot password: reset code sent'],
      ['MT-11-2-reset-email.png', 'The reset email arrived in the inbox'],
      ['MT-11-3-password-reset.png', 'Password reset with the code'],
      ['MT-11-4-login.png', 'Signed in with the new password'],
    ],
  },
  'MT-12': {
    result: 'PASS', at: 'Nov 24, 2026 10:45 PM',
    actual: 'With consent ticked and no photos, Submit for review is blocked by the browser: "Please select a file." on the National ID front; nothing is submitted.',
    screenshots: [['MT-12-no-photos-blocked.png', 'Consent ticked, no photos: submit blocked ("Please select a file.")']],
  },
  'MT-13': {
    result: 'PASS', at: 'Nov 24, 2026 10:50 PM',
    actual: 'All 5 wizard steps filled; Publish Listing is refused with "Complete your ID review before creating or publishing a listing." The listing is not created.',
    screenshots: [['MT-13-publish-blocked.png', 'Publish refused: ID review required']],
  },
  'MT-14': {
    result: 'PASS', at: 'Nov 29, 2026 5:13–5:17 PM',
    actual: 'The account name ("Test Drei") did not match the name on the submitted ID, so the admin rejected it with the reason "The name on your ID does not match your account name (Test Drei). Please update your account name to match your ID, then submit again." The member’s ID review page shows "Your previous submission was not approved." with that reason and lets them submit new photos; the member was also notified. The ID photos were deleted after the decision.',
    screenshots: [
      ['MT-14-admin-rejected.png', 'Admin: submission #1 Rejected, with the reason'],
      ['MT-14-member-sees-reason.png', 'Member: "Your previous submission was not approved" with the reason'],
    ],
  },
  'MT-15': {
    result: 'PASS', at: 'Nov 29, 2026 5:11–5:23 PM',
    actual: 'The face check ran on the ID and selfie (score 0.5145) and the submission reached the admin. After the member corrected the account name and resubmitted, the admin approved it; the member was notified "Your identity review was approved. You can rent and publish listings." and the ID review page shows "ID reviewed". This was a test approval: the issuer check is required by the form and was selected to finish the test, but the issuer (LTO) was not actually contacted, as stated in the review note. Observation O-02: the app could not read the name from a clear driver’s license ("Name unreadable"), so the admin has to read it by hand. Personal details are blurred in the screenshots.',
    screenshots: [
      ['MT-15-1-face-check-small-portrait.png', 'November 24: an ID front with a small portrait is refused by the face check'],
      ['MT-15-2-submitted.png', 'November 29: ID and selfie submitted, awaiting admin review'],
      ['MT-15-3-resubmit-form.png', 'Resubmission after correcting the account name'],
      ['MT-15-4-admin-approved.png', 'Admin: submission #2 Approved (test approval note)'],
    ],
  },
  'MT-16': {
    result: 'PASS', at: 'Nov 29, 2026 5:28–5:31 PM',
    actual: 'Gabriel requested QA213O Mountain Bike for Dec 14–16 and the tester’s approved account requested Dec 15–16. When Sofia sent Gabriel’s request for agreement, the tester’s request changed to Rejected with "These dates were booked by another renter." and the tester got a "Request declined" notification.',
    screenshots: [
      ['MT-16-1b-gabriel-request-dec14.png', 'First renter (Gabriel): request for Dec 14–16'],
      ['MT-16-2-second-renter-request.png', 'Second renter: overlapping request for Dec 15–16'],
      ['MT-16-3-owner-sends-first-for-agreement.png', 'Owner sends the first request for agreement'],
      ['MT-16-4-second-request-auto-declined.png', 'Second request: Rejected, "These dates were booked by another renter."'],
    ],
  },
  'MT-17': {
    result: 'PASS', at: 'Nov 29, 2026 5:32 PM',
    actual: 'Choosing the booked dates (Dec 15–16) offered "Join waitlist for these dates". Joining showed "Joined the waitlist for your exact dates. We will notify you when they are available. No payment or reservation has been made." and the cart lists the waitlist entry.',
    screenshots: [
      ['MT-17-1-waitlist-option.png', 'Booked dates: "Join waitlist for these dates" offered'],
      ['MT-17-2-joined-waitlist.png', '"Joined the waitlist"; entry listed in the cart'],
    ],
  },
  'MT-18': {
    result: 'PASS', at: 'Nov 30, 2026 10:16–10:19 AM',
    actual: 'Re-tested after the scheduler fix (commit f85f456). Gabriel requested QAXE0O Camping Tent for Dec 20–21 and Sofia sent it for agreement; the tester’s approved account joined the waitlist for the same dates. Gabriel cancelled at 10:18 AM and about 30 seconds later the tester received exactly one "Your waitlisted dates are available" alert for the Camping Tent; the cart entry changed to "Availability alert sent — check dates again". (November 29: FAIL, no alert, because the scheduler did not run; H-07, now fixed.)',
    screenshots: [
      ['MT-18-1-first-renter-request.png', 'First renter (Gabriel) requests Dec 20–21'],
      ['MT-18-2-owner-sends-for-agreement.png', 'Owner sends it for agreement, blocking the dates'],
      ['MT-18-3-second-renter-joins-waitlist.png', 'Second renter joins the waitlist'],
      ['MT-18-4-first-renter-cancels.png', 'First renter cancels at 10:18 AM'],
      ['MT-18-5-waitlist-alert-received.png', 'One "Your waitlisted dates are available" alert, 5 seconds old'],
      ['MT-18-6-alert-sent-in-cart.png', 'Cart: "Availability alert sent — check dates again"'],
    ],
  },
  'MT-19': {
    result: 'PASS', at: 'Nov 29, 2026 5:36 PM',
    actual: 'Before: the ID review page showed "ID reviewed. Your identity check is complete." The member changed the profile name and saved ("Changes saved."). After: the ID review page asks for a new ID submission, so the approval was cleared.',
    screenshots: [
      ['MT-19-1-before-id-reviewed.png', 'Before: ID reviewed'],
      ['MT-19-2-name-changed.png', 'Profile name changed and saved'],
      ['MT-19-3-id-review-required-again.png', 'After: ID review required again'],
    ],
  },
  'MT-20': {
    result: 'PASS', at: 'Nov 24, 2026 10:56–10:59 PM',
    actual: 'The admin suspended the Google member; signing in with Google then showed "Your account has been suspended. Please contact support for assistance." (H-05 is fixed). The admin reactivated the account afterwards.',
    screenshots: [
      ['MT-20-1-admin-suspended.png', 'Admin: the account is Suspended'],
      ['MT-20-2-google-login-suspended.png', 'Google sign-in refused with the suspension notice'],
      ['MT-20-3-admin-reactivated.png', 'Admin: the account is Active again'],
    ],
  },
  'MT-21': {
    result: 'PASS', at: 'Nov 24, 2026 10:52 PM',
    actual: 'A Google-only member can now close the account: the confirmation offers "Delete with Google" (no Lendly password needed). The tester confirmed with Google and the account was deleted.',
    screenshots: [['MT-21-delete-with-google.png', 'Account deletion with "Delete with Google"']],
  },
};

module.exports = previous.map((m) => {
  const r = RESULTS[m.id];
  return {
    id: m.id, area: m.area, req: m.req, title: m.title, steps: m.steps, expected: m.expected,
    actual: r ? r.actual : 'Not run yet on lendly.live.',
    result: r ? r.result : 'NOT RUN',
    at: r ? r.at : '—',
    screenshots: r ? r.screenshots.map(([file, caption]) => [`manual-live/${file}`, caption]) : [],
  };
});
