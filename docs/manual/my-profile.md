---
title: My Profile
summary: Add your photo, keep your phone and e-mail, look after your sign-in and see where you are signed in.
order: 5
---

**My Profile** is the page about your own account. Every person who signs in has it, whatever their role. It changes
only your account, never another person's.

## Your Profile Page {#my-profile-page screen=account.profile}

The page shows your photo, your name, your user name and your role. Beside them are your contact details, your
sign-in, the look of the screen and the places you are signed in. On a phone they are one below another.

![My Profile](shot:my-profile-overview)

Your name, user name and role are not changed here. Ask an administrator if one of them is wrong.

If an administrator has linked your account to your record in Personnel, **My Member Record** shows what payroll says about you. A mistake there is corrected in payroll.

### Open My Profile {#my-profile-open}

1. Open the account menu. It is at the bottom of the sidebar, or at the top right on a phone.
2. Press **My Profile**.

## Your Photo {#my-profile-photo screen=account.profile}

Your photo shows in the account menu, on the lock screen, on **Manage Users** and beside your name in the Audit
Trail. Without one, your initials are shown. Every person who signs in can see it.

### Add or change your photo {#my-profile-add-photo}

1. Press **Upload Photo**, or **Change Photo** when you have one.
2. Press **Choose a File** and pick a picture of yourself. It must be a JPG, PNG or WebP of at most 5 MB.
3. **Crop Photo** opens. Drag the picture to place your face in the circle. You can also use the arrow keys.
4. Move **Zoom** to make your face larger or smaller.
5. Press **Use Photo**. The message **Photo saved.** shows.

![Choosing a picture](shot:my-profile-upload)

Only the square you see is kept. The file you chose stays on your device.

If the box says a file **is not a picture**, choose a photograph saved as JPG, PNG or WebP. A scanned PDF does not
work.

### Remove your photo {#my-profile-remove-photo}

1. Press **Remove Photo**.
2. Press **Remove**. Your initials are shown again.

## Your Contact Details {#my-profile-contact screen=account.profile}

**Phone** and **E-mail** are yours to keep up to date. **Forgot password?** on the sign-in page sends its code to
the e-mail address here.

### Change your phone or e-mail {#my-profile-change-contact}

1. In **My Contact Details**, type your number in **Phone** and your address in **E-mail**.
2. Press **Save**.
3. If you changed the e-mail, **Confirm It Is You** opens. Type your password, or press **2FA Code** and type a
   code from your authenticator app.
4. Press **Change E-mail**. The message **Saved.** shows.

> **Important:** When your e-mail changes, a notice goes to the old address. If you get one and you did not change
> it, tell an administrator at once.

## Your Sign-In {#my-profile-security screen=account.profile}

**Sign-In and Security** holds your password, two-step sign-in and recovery codes.

![Sign-In and Security](shot:my-profile-security)

### Change your password {#my-profile-change-password}

1. Press **Change Password**.
2. Type your present password, then your new password twice.
3. Press **Change Password**. Every other place you were signed in is signed out.

### Set up two-step sign-in on a new phone {#my-profile-two-step}

Do this when you have a new phone and still have the old one, or a recovery code.

1. Press **Set Up Again**.
2. **Confirm It Is You** opens. Type your password and press **Continue**.
3. In the authenticator app on the new phone, add an account and scan the picture on the screen. If you cannot
   scan it, type the key under it into the app.
4. Type the 6 digits the app shows in **Code from Your Authenticator App**.
5. Press **Turn On**.

The old phone keeps working until you press **Turn On** with a right code. If you close the box first, nothing
changes. Two-step sign-in cannot be turned off.

If you have neither your old phone nor a recovery code, you cannot sign in. Ask an administrator to reset your 2FA.

### Make new recovery codes {#my-profile-recovery-codes}

Make new codes when you have used most of them, or when someone else may have seen them.

1. Press **Make New Codes**.
2. **Confirm It Is You** opens. Type your password and press **Make New Codes**.
3. Ten codes are shown. Press **Copy Codes** and keep them somewhere safe, apart from your phone, or write them
   down.
4. Press **I Have Saved Them**.

> **Important:** The codes are shown only once. The old ones stop working as soon as the new ones are made.

## Light or Dark {#my-profile-look screen=account.profile}

### Choose the look of the screen {#my-profile-light-dark}

1. In **Light or Dark**, press **Light** or **Dark**. The screen changes at once.

The choice is remembered on this device. It is the same setting as **Dark Mode** in the account menu.

## Where You Are Signed In {#my-profile-sessions screen=account.profile}

The list shows each browser or device that is signed in to your account, when it signed in and when it was last
used. **This Device** is the one you are using.

![The places you are signed in](shot:my-profile-signed-in)

### Sign out another device {#my-profile-sign-out-device}

1. Find the device in **Where I Am Signed In**.
2. Press **Sign Out** beside it.
3. Press **Sign Out** again. That device goes back to the sign-in page at its next step.

### Sign out every other device {#my-profile-sign-out-others}

1. Press **Sign Out All Others**. The button shows when you are signed in in more than one place.
2. Press **Sign Out**.

> **Tip:** If you see a device you do not know, sign it out, change your password and tell an administrator.

```shot my-profile-overview
open: #profile
as: accountant
crop: #app-main
height: 440
marks:
  1: button "Upload Photo" | Add your photo
  2: button "Save" | Save your phone and e-mail
```

```shot my-profile-upload
open: #profile
as: accountant
do:
  - click: button "Upload Photo"
  - wait: text "Choose a File"
crop: modal
marks:
  1: text "Choose a File" | Pick a picture
```

```shot my-profile-security
open: #profile
as: accountant
session: own
do:
  - click: button "Make New Codes"
  - fill: css #overlay-root [name="password"] = Ledger@123
  - click: button "Make New Codes"
  - click: button "I Have Saved Them"
crop: [data-panel="security"]
marks:
  1: button "Change Password" | Choose a new password
  2: button "Set Up Again" | For a new phone
  3: button "Make New Codes" | Ten new recovery codes
```

```shot my-profile-signed-in
open: #profile
as: accountant
do:
  - wait: css [data-session="current"]
crop: [data-panel="sessions"]
height: 360
marks:
  1: css [data-panel="sessions"] [data-session="current"] | This device
```
