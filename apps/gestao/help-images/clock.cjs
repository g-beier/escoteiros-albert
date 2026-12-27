// Relógio do servidor das capturas: "hoje" é sempre HELP_IMAGES_TODAY, para as imagens não mudarem a cada execução.
const RealDate = Date;
const offset = new RealDate(`${process.env.HELP_IMAGES_TODAY}T10:00:00-03:00`).getTime() - RealDate.now();
globalThis.Date = class Date extends RealDate {
  constructor(...args) {
    if (args.length) super(...args);
    else super(RealDate.now() + offset);
  }
  // próprios, não herdados: o Next copia só as propriedades próprias de Date
  static UTC = RealDate.UTC;
  static parse = RealDate.parse;
  static now() {
    return RealDate.now() + offset;
  }
};
