export type Language = 'rw' | 'en' | 'fr';

export type SessionUser = {
  id: string;
  phone: string;
  language: Language;
};
