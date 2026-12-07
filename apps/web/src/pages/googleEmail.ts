/** Carries the Google email from the login page to the join form without putting it in the address. */
let email = '';

export const rememberGoogleEmail = (value: string): void => {
  email = value;
};

export const takeGoogleEmail = (): string => email;
