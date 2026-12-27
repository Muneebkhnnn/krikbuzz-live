// Works without any AI, so obvious abuse is blocked even when every provider is down
const words = /(\b(f+u+c+k|shit|bitch|asshole|bastard|cunt|slut|whore|dickhead|motherf|chutiy|madarch[o0]d|bh?[ae]nch[o0]d|bhosd|gandu|harami|kamin[ae]\b|randi\b|kys\b|idiot|moron|retard|scum\b)|go die|(kill|hurt) (you|u)\b|kill (yourself|urself)|मादरचोद|भेनचोद|बहनचोद|चूतिया|गांडू|भोसड|हरामी)/i;
const leet = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', '@': 'a', $: 's', '!': 'i' };

export function blocked(text) {
  const plain = text.toLowerCase();
  const decoded = plain.replace(/[0134@$!](?=[a-z])|(?<=[a-z])[0134@$!]/g, c => leet[c]);
  const joined = decoded.replace(/\b(\w)[\s.*_-]+(?=\w\b)/g, '$1'); // f u c k
  const short = decoded.replace(/(.)\1{2,}/g, '$1'); // fuuuuck
  return [plain, decoded, joined, short].some(t => words.test(t));
}
