package com.aistudyhub.service;

import java.text.Normalizer;
import java.util.*;
import java.util.regex.Pattern;

/** BM25 over the current readable documents or the passages of a single document. */
final class LexicalSearch {
    private static final Pattern WORD = Pattern.compile("[\\p{L}\\p{M}\\p{N}]+");
    private static final Pattern MARKS = Pattern.compile("\\p{M}+");

    record Text(String title, String body) {}
    private record Match(Map<String, Double> counts, int length) {}

    static String fold(String text) {
        return MARKS.matcher(Normalizer.normalize(text.toLowerCase(Locale.ROOT)
                .replace('\u0111', 'd'), Normalizer.Form.NFD)).replaceAll("");
    }

    static List<String> words(String text) {
        String normalized = Normalizer.normalize(Objects.toString(text, ""), Normalizer.Form.NFC);
        return WORD.matcher(normalized.toLowerCase(Locale.ROOT)).results().map(m -> m.group()).toList();
    }

    private static int count(String text, Map<String, Set<String>> query,
                             Map<String, Double> counts, double boost) {
        var tokens = words(text);
        for (String token : tokens) {
            String key = fold(token);
            var variants = query.get(key);
            if (variants != null) counts.merge(key, boost * (variants.contains(token) ? 1 : 0.65), Double::sum);
        }
        return tokens.size();
    }

    static double[] score(String question, List<Text> texts) {
        double[] scores = new double[texts.size()];
        var query = new HashMap<String, Set<String>>();
        for (String token : words(question))
            query.computeIfAbsent(fold(token), k -> new HashSet<>()).add(token);
        if (query.isEmpty() || texts.isEmpty()) return scores;

        var frequency = new HashMap<String, Integer>();
        var matches = new ArrayList<Match>();
        double total = 0;
        for (Text text : texts) {
            var counts = new HashMap<String, Double>();
            int length = count(text.title(), query, counts, 3) + count(text.body(), query, counts, 1);
            for (String term : counts.keySet()) frequency.merge(term, 1, Integer::sum);
            matches.add(new Match(counts, length));
            total += length;
        }
        double average = Math.max(1, total / texts.size());
        for (int i = 0; i < matches.size(); i++) {
            var match = matches.get(i);
            double penalty = 1.2 * (0.25 + 0.75 * match.length() / average);
            for (var entry : match.counts().entrySet()) {
                int df = frequency.get(entry.getKey());
                double idf = Math.log1p((texts.size() - df + 0.5) / (df + 0.5));
                double tf = entry.getValue();
                scores[i] += idf * (2.2 * tf) / (tf + penalty);
            }
            // Normalize for corpus size so lexical and E5 scores remain comparable.
            scores[i] /= Math.log1p((texts.size() - 0.5) / 1.5) * Math.sqrt(Math.max(1, frequency.size()));
        }
        return scores;
    }
}
