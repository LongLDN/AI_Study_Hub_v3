package com.aistudyhub.service;

import java.text.Normalizer;
import java.util.*;
import java.util.regex.Pattern;

/** One bounded semantic search per chat turn, shared by document and passage ranking. */
final class LocalSemanticSearch {
    private static final Pattern MARKS = Pattern.compile("\\p{M}+");
    private static final Pattern BREAKS = Pattern.compile("[^\\p{L}\\p{N}]+");
    private final AiGateway gateway;
    private final String query;
    private long remainingMillis = 12_000;
    private boolean unavailable;

    LocalSemanticSearch(AiGateway gateway, String query) {
        this.gateway = gateway;
        this.query = query.substring(0, Math.min(4000, query.length()));
    }

    double[] rank(List<String> texts) {
        double[] scores = distributionalScores(query, texts);
        for (int start = 0; start < texts.size() && !unavailable && remainingMillis > 100; start += 32) {
            var batch = texts.subList(start, Math.min(start + 32, texts.size())).stream()
                    .map(text -> text.substring(0, Math.min(text.length(), 4000))).toList();
            long before = System.nanoTime();
            try {
                double[] cosine = gateway.localSimilarities(query, batch, remainingMillis);
                if (cosine == null || cosine.length != batch.size()) {
                    unavailable = true;
                    break;
                }
                for (int i = 0; i < cosine.length; i++) {
                    if (Double.isFinite(cosine[i]))
                        scores[start + i] = 0.25 * scores[start + i] + semanticWeight(cosine[i]);
                }
            } catch (RuntimeException failure) {
                unavailable = true;
                org.slf4j.LoggerFactory.getLogger(LocalSemanticSearch.class)
                        .warn("Local E5 unavailable, retaining lexical scores ({})", failure.getClass().getSimpleName());
            } finally {
                remainingMillis -= (System.nanoTime() - before) / 1_000_000;
            }
        }
        return scores;
    }

    static double semanticWeight(double cosine) {
        return Math.clamp((cosine - 0.76) * 20, 0, 3);
    }

    private static Set<String> features(String text) {
        String normalized = BREAKS.matcher(MARKS.matcher(Normalizer.normalize(
                text.toLowerCase(Locale.ROOT).replace('đ', 'd'), Normalizer.Form.NFD)).replaceAll(""))
                .replaceAll(" ");
        var terms = new HashSet<String>();
        for (String term : normalized.split(" "))
            if (!term.isBlank()) terms.add(term);
        return terms;
    }

    static double[] distributionalScores(String query, List<String> texts) {
        var terms = features(query);
        var docs = texts.stream().map(LocalSemanticSearch::features).toList();
        var frequency = new HashMap<String, Integer>();
        var related = new HashMap<String, Integer>();
        var scores = new double[docs.size()];
        for (var doc : docs)
            for (var term : doc) frequency.merge(term, 1, Integer::sum);
        terms.removeIf(term -> frequency.getOrDefault(term, 0) > docs.size() / 2);
        int seeds = 0;
        for (var doc : docs) {
            if (!Collections.disjoint(terms, doc)) {
                seeds++;
                for (String term : doc) related.merge(term, 1, Integer::sum);
            }
        }
        // Expand with terms shared by matching passages. Downweight ubiquitous vocabulary.
        if (seeds == 0 || seeds == docs.size()) return scores;
        var weights = new HashMap<String, Double>();
        for (var entry : related.entrySet()) {
            String term = entry.getKey();
            int count = frequency.get(term);
            if (terms.contains(term) || count < 2 || count == docs.size()) continue;
            weights.put(term, entry.getValue() / (double) seeds * Math.log((docs.size() + 1.0) / count));
        }
        for (int i = 0; i < docs.size(); i++) {
            double affinity = 0;
            for (String term : docs.get(i)) affinity += weights.getOrDefault(term, 0.0);
            scores[i] += Math.min(0.8, affinity / Math.sqrt(1 + docs.get(i).size()));
        }
        return scores;
    }
}
