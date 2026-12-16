import { Star } from "lucide-react";

// Depoimentos REAIS extraídos das avaliações do Google (5 estrelas).
// Nome exibido: primeiro nome + inicial do sobrenome.
const testimonials = [
  {
    name: "Sylvinha B.",
    text: "Me surpreendeu desde o primeiro contato. Pedi informações pelo Instagram e a Julia me ajudou a finalizar o pedido e fez a minha entrega no mesmo dia. As marmitas vieram numa sacolinha linda. Adorei o cuidado em todos os detalhes e a comida muito saborosa! Nota 10/10.",
    stars: 5,
  },
  {
    name: "Thiago M.",
    text: "Finalmente encontrei uma marmita com gostinho de comida caseira, opções variadas e um ótimo custo! Vale super a pena e recomendo! Comprarei outras vezes, comida deliciosa e temperadinha!",
    stars: 5,
  },
  {
    name: "Claudio O.",
    text: "Jiló Marmitas Artesanais é excelente. A comida é muito gostosa e o atendimento é ótimo. Recomendo.",
    stars: 5,
  },
  // 4º depoimento real (layout atual tem 3 slots) — Luiz decide se inclui:
  // {
  //   name: "João D.",
  //   text: "Muito boa a comida que servem na marmita... me surpreendeu!",
  //   stars: 5,
  // },
];

const Testimonials = () => {
  return (
    <section className="py-16 lg:py-20">
      <div className="container mx-auto px-4">
        <div className="text-center mb-12">
          <p className="text-accent text-xs uppercase tracking-widest font-semibold mb-2 font-sans">Depoimentos</p>
          <h2 className="text-3xl lg:text-4xl">O que nossos clientes dizem</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-4xl mx-auto">
          {testimonials.map((t) => (
            <div key={t.name} className="bg-card rounded-2xl border p-6">
              <div className="flex gap-1 mb-4">
                {Array.from({ length: t.stars }).map((_, i) => (
                  <Star key={i} className="h-4 w-4 text-accent fill-accent" />
                ))}
              </div>
              <p className="text-sm font-sans text-foreground/80 mb-4 leading-relaxed">"{t.text}"</p>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm font-sans">
                  {t.name[0]}
                </div>
                <div>
                  <p className="font-semibold text-sm font-sans">{t.name}</p>
                  <p className="text-xs text-muted-foreground font-sans">Avaliação no Google</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Testimonials;
