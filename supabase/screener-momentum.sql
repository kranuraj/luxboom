-- New screener (7 Dec): price ≥ 50, ADR > 4.5%, 70%+ above the 52-week low, 30-day average turnover > 7M,
-- today's turnover > 3M, EMA 8 > EMA 21, price > EMA 60. NSE only. Safe to run twice.
insert into public.screeners (name, note, rule, ast, exchange, position) values
  ('Momentum 70% off lows', 'Price ≥ 50, ADR > 4.5%, 70%+ above 52W low, turnover 30D avg > 7M and today > 3M, EMA 8 > 21, price > EMA 60', 'close >= 50
avg(high / low, 20) > 1.045
close >= 1.7 * 52 week low
avg(close * volume, 30) > 7000000
close * volume > 3000000
ema(close, 8) > ema(close, 21)
close > ema(close, 60)', '{"k":"and","parts":[{"k":"cmp","o":">=","l":{"k":"field","f":"close","tf":"D","ago":0},"r":{"k":"num","v":50}},{"k":"cmp","o":">","l":{"k":"fn","fn":"avg","tf":"D","ago":0,"n":20,"of":{"k":"bin","o":"/","l":{"k":"field","f":"high","tf":"D","ago":0},"r":{"k":"field","f":"low","tf":"D","ago":0}}},"r":{"k":"num","v":1.045}},{"k":"cmp","o":">=","l":{"k":"field","f":"close","tf":"D","ago":0},"r":{"k":"bin","o":"*","l":{"k":"num","v":1.7},"r":{"k":"fn","fn":"min","tf":"W","ago":0,"n":52,"of":{"k":"field","f":"low","tf":"W","ago":0}}}},{"k":"cmp","o":">","l":{"k":"fn","fn":"avg","tf":"D","ago":0,"n":30,"of":{"k":"bin","o":"*","l":{"k":"field","f":"close","tf":"D","ago":0},"r":{"k":"field","f":"volume","tf":"D","ago":0}}},"r":{"k":"num","v":7000000}},{"k":"cmp","o":">","l":{"k":"bin","o":"*","l":{"k":"field","f":"close","tf":"D","ago":0},"r":{"k":"field","f":"volume","tf":"D","ago":0}},"r":{"k":"num","v":3000000}},{"k":"cmp","o":">","l":{"k":"fn","fn":"ema","tf":"D","ago":0,"n":8,"of":{"k":"field","f":"close","tf":"D","ago":0}},"r":{"k":"fn","fn":"ema","tf":"D","ago":0,"n":21,"of":{"k":"field","f":"close","tf":"D","ago":0}}},{"k":"cmp","o":">","l":{"k":"field","f":"close","tf":"D","ago":0},"r":{"k":"fn","fn":"ema","tf":"D","ago":0,"n":60,"of":{"k":"field","f":"close","tf":"D","ago":0}}}]}'::jsonb, 'NSE', 10)
on conflict (name) do nothing;
