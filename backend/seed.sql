-- AI Coach Entretien Cadre: initial balances (applied on every deploy, never overwrites usage).
-- Gilles Bonelli (admin): 30 h of minutes. Any other e-mail is created on its first visit with FR_DEFAULT_MINUTES (3 min, 2 free).
INSERT OR IGNORE INTO accounts(email,limit_seconds,used_seconds,sessions,note,created_at,updated_at) VALUES('gilles.bonelli@seethenextmove.com',108000,0,0,'Administrateur',1798823526000,1798823526000);
