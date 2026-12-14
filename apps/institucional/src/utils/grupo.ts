import { WHATSAPP_CONVITE, WHATSAPP_URL } from '~/navigation';

/** Fatos do grupo repetidos em várias seções: uma fonte só. Valores conferidos com a diretoria a cada ano. */
export const ENDERECO = {
  rua: 'Rua Coronel Camisão, 30',
  bairro: 'Higienópolis',
  referencia: 'no subsolo da Igreja Martin Luther, junto ao Colégio Pastor Dohms',
  mapa: 'https://www.google.com/maps/search/?api=1&query=Rua+Coronel+Camis%C3%A3o%2C+30+-+Higien%C3%B3polis%2C+Porto+Alegre+-+RS',
};

export const CUSTOS = {
  registroProvisorio: 'R$ 9,50',
  diasProvisorio: 30,
  mensalidade: 'R$ 30,00',
  taxaAnual: 'R$ 160,00', // aproximada: reajustada pelos níveis Nacional e Regional
};

/** Número do WhatsApp como aparece para as pessoas. */
export const WHATSAPP_NUMERO = '(51) 99579-4880';

/** WhatsApp com a primeira mensagem já escrita (definido em navigation.js, que o cabeçalho e o rodapé usam). */
export { WHATSAPP_CONVITE };

/** WhatsApp para quem quer ser voluntário, com a primeira mensagem já escrita. */
export const WHATSAPP_VOLUNTARIO = `${WHATSAPP_URL}?text=${encodeURIComponent(
  'Olá! Tenho interesse em ser voluntário no Grupo Escoteiro Albert Schweitzer.'
)}`;
