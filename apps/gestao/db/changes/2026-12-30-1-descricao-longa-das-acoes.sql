-- Descrição da ação com até 300 caracteres (eram 160): as frases do Doc 02 cabem inteiras. As que a conversão da planilha
-- cortou voltam a ficar completas: o texto inteiro tinha ido para a observação. O app anterior continua funcionando.
begin;

alter table public.tasks drop constraint if exists tasks_title;
alter table public.tasks add constraint tasks_title
  CHECK (((char_length(title) >= 2) AND (char_length(title) <= 300)));

update public.tasks set title = notes, notes = null
where char_length(notes) <= 300 and notes !~ '\n' and (
  -- cortada na palavra, com reticências
  (title like '%…' and left(notes, char_length(title) - 1) = left(title, -1))
  -- cortada na primeira frase: faltou a parte ("… – Avaliação do primeiro evento")
  or left(notes, char_length(title) + 4) = title || '. – '
);

commit;
