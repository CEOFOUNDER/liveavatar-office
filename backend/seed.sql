-- AI Coach Entretien Cadre: initial balances (applied on every deploy, never overwrites usage).
-- Gilles Bonelli (admin): 30 h of minutes. Standard trial account: 30 min, declining.
INSERT OR IGNORE INTO accounts(email,limit_seconds,used_seconds,sessions,note,created_at,updated_at) VALUES('gilles.bonelli@seethenextmove.com',108000,0,0,'Administrateur',1798823526000,1798823526000);
INSERT OR IGNORE INTO accounts(email,limit_seconds,used_seconds,sessions,note,created_at,updated_at) VALUES('gilles.bonelli@gmail.com',1800,0,0,'Compte d essai standard (30 min)',1798823526000,1798823526000);
