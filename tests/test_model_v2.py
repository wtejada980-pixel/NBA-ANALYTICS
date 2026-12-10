"""Pruebas v2 aisladas: sin red ni probabilidades inventadas."""
import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import model_v2
import validation


def event(gid, day, home="10", away="20", hp=125, ap=105):
    return {
        "id": str(gid), "datetime": day + "T23:00:00Z",
        "status": "post",
        "home": {"id": home}, "away": {"id": away},
        "home_score": hp, "away_score": ap,
    }


def team(margin, wins, pts, allowed, n=10):
    return {
        "form": {"played": n, "margin": margin,
                 "win_rate": wins, "points_for": pts, "points_against": allowed},
        "rest_days": 2, "players": [], "player_trend": 0,
    }


class ModelTests(unittest.TestCase):
    def test_elo_changes_only_with_prior_games(self):
        old = event("1", "2026-10-28")
        future = event("2", "2026-11-09", hp=80, ap=130)
        cutoff = "2026-11-06T00:00:00Z"
        ratings = model_v2.elo_before([old, future], cutoff)
        baseline = model_v2.elo_before([old], cutoff)
        self.assertEqual(ratings, baseline)
        self.assertGreater(ratings["10"], ratings["20"])

    def test_elo_baseline_only_uses_given_ratings(self):
        game = {"home":{"id":"10"},"away":{"id":"20"}}
        first = model_v2.elo_baseline_probability(game,{})
        strong = model_v2.elo_baseline_probability(game,{"10":1650,"20":1450})
        self.assertGreater(strong, first)
        self.assertGreater(first,50)

    def test_elo_reverses_when_underdog_wins(self):
        g = event("1", "2026-10-28", hp=95, ap=110)
        r = model_v2.elo_before([g], "2026-11-06T00:00:00Z")
        self.assertGreater(r["20"], r["10"])

    def test_stronger_team_favored_and_probabilities_sum_100(self):
        game = {"home": {"id": "10"}, "away": {"id": "20"}}
        teams = {"10": team(10, .8, 120, 106), "20": team(-8, .2, 101, 120)}
        result = model_v2.predict(game, teams, {"10": 1570, "20": 1430})
        self.assertGreater(result["home_pct"], result["away_pct"])
        self.assertEqual(result["home_pct"] + result["away_pct"], 100.0)
        self.assertEqual(result["model"], "elo-forma10-v2")
        self.assertFalse(result["calibrated"])
        self.assertTrue(result["reason"].startswith("Ventaja por "))
        self.assertLessEqual(len(result["reason"]), 140)

    def test_not_enough_prior_games_is_abstention(self):
        game = {"home": {"id": "10"}, "away": {"id": "20"}}
        teams = {"10": team(10,.9,118,101,n=3), "20": team(-10,.1,101,118,n=10)}
        self.assertIsNone(model_v2.predict(game, teams, {}))

    def test_small_sample_is_conservative(self):
        game = {"home": {"id": "10"}, "away": {"id": "20"}}
        a = {"10": team(12,.9,130,103,n=4), "20": team(-12,.1,95,128,n=4)}
        b = {"10": team(12,.9,130,103,n=10), "20": team(-12,.1,95,128,n=10)}
        pa = model_v2.predict(game, a, {"10": 1600, "20": 1400})
        pb = model_v2.predict(game, b, {"10": 1600, "20": 1400})
        self.assertLess(pa["home_pct"], pb["home_pct"])


class ValidationTests(unittest.TestCase):
    def test_brier_and_accuracy(self):
        records = {
            "a": {"home_pct": 80, "model": "v2", "result": {"winner": "home"}},
            "b": {"home_pct": 20, "model": "v2", "result": {"winner": "away"}},
            "c": {"home_pct": 45, "model": "v2", "result": None},
        }
        report = validation.evaluate(records)
        self.assertEqual(report["completed_predictions"], 2)
        self.assertAlmostEqual(report["brier_score"], .04)
        self.assertEqual(report["favorite_accuracy_pct"], 100.0)
        self.assertEqual(report["by_model"]["v2"]["n"], 2)
        self.assertEqual(len(report["calibration"]), 2)

    def test_empty_history_and_bad_probabilities(self):
        self.assertIsNone(validation.evaluate({})["brier_score"])
        records = {"x": {"home_pct": "nan", "result": {"winner": "home"}}}
        self.assertEqual(validation.evaluate(records)["completed_predictions"], 0)

    def test_baseline_compare_same_set_only(self):
        records = {
          "a":{"home_pct":70,"elo_baseline_home_pct":60,"result":{"winner":"home"}},
          "b":{"home_pct":80,"result":{"winner":"away"}}
        }
        report = validation.evaluate(records)
        self.assertEqual(report["completed_predictions"],2)
        self.assertEqual(report["elo_comparison"]["n"],1)
        self.assertAlmostEqual(report["elo_comparison"]["model_brier"],.09)
        self.assertAlmostEqual(report["elo_comparison"]["elo_brier"],.16)

    def test_never_grade_predictions_after_tipoff(self):
        records={"a":{"home_pct":99,"result":{"winner":"home"},
          "predicted_at":"2026-11-06T20:01:00Z",
          "scheduled_at":"2026-11-06T20:00:00Z"}}
        self.assertEqual(validation.evaluate(records)["completed_predictions"],0)

    def test_brier_penalizes_overconfident_errors(self):
        good = validation.evaluate({"1": {"home_pct": 60, "result": {"winner": "home"}}})
        bad = validation.evaluate({"1": {"home_pct": 95, "result": {"winner": "away"}}})
        self.assertLess(good["brier_score"], bad["brier_score"])

    def test_prospective_models_are_compared_on_the_same_completed_games(self):
        capture = {'predicted_at':'2026-11-06T19:00:00Z',
          'scheduled_at':'2026-11-06T20:00:00Z',
          'v2_home_pct':65,'v3_home_pct':55,'hybrid_home_pct':60,
          'v2_weight_pct':50,'v3_weight_pct':50}
        records = {
          'home': {'home_pct':60,'result':{'winner':'home'},
            'scheduled_at':'2026-11-06T20:00:00Z','predicted_at':'2026-11-06T19:00:00Z',
            'model_comparisons':[capture]},
          'away': {'home_pct':42.5,'result':{'winner':'away'},
            'scheduled_at':'2026-11-07T20:00:00Z','predicted_at':'2026-11-07T19:00:00Z',
            'model_comparisons':[{'predicted_at':'2026-11-07T19:00:00Z',
              'scheduled_at':'2026-11-07T20:00:00Z','v2_home_pct':40,
              'v3_home_pct':45,'hybrid_home_pct':42.5}]},
          'pending': {'result':None,'scheduled_at':'2026-11-08T20:00:00Z',
            'model_comparisons':[{'predicted_at':'2026-11-08T19:00:00Z',
              'scheduled_at':'2026-11-08T20:00:00Z','v2_home_pct':50,
              'v3_home_pct':50,'hybrid_home_pct':50}]},
        }
        report = validation.evaluate(records)['prospective_model_comparison']
        self.assertEqual(report['completed_paired_games'],2)
        self.assertEqual(report['pending_forecasts'],1)
        self.assertEqual({m['n'] for m in report['models'].values()},{2})
        self.assertEqual(report['models']['hybrid']['favorite_accuracy_pct'],100.0)

    def test_prospective_models_ignore_comparisons_saved_after_tipoff(self):
        records={'late': {'home_pct':60,'result':{'winner':'home'},
          'scheduled_at':'2026-11-06T20:00:00Z','model_comparisons':[
            {'predicted_at':'2026-11-06T20:01:00Z','scheduled_at':'2026-11-06T20:00:00Z',
             'v2_home_pct':60,'v3_home_pct':60,'hybrid_home_pct':60}]}}
        report=validation.evaluate(records)['prospective_model_comparison']
        self.assertEqual(report['completed_paired_games'],0)
        self.assertEqual(report['models']['v2']['n'],0)


    def test_paired_diagnostics_use_latest_valid_pregame_capture(self):
        scheduled = "2026-11-06T20:00:00Z"
        def capture(stamp, v2, hybrid):
            return dict(predicted_at=stamp, scheduled_at=scheduled,
                        v2_home_pct=v2, v3_home_pct=65, hybrid_home_pct=hybrid)
        def game(winner, *entries):
            return dict(scheduled_at=scheduled, home="Casa", away="Visita",
                        result=dict(winner=winner, home_score=100, away_score=101),
                        model_comparisons=list(entries))
        early = "2026-11-06T18:00:00Z"
        recent = "2026-11-06T19:00:00Z"
        rows = {
            "road-miss": game("home", capture(early, 48, 71), capture(recent, 60, 23),
                              capture("2026-11-06T19:30:00Z", 60, None),
                              capture("2026-11-06T19:40:00", 60, 2),
                              capture(scheduled, 60, 1)),
            "home-win": game("home", capture(early, 45, 82)),
            "home-miss": game("away", capture(early, 68, 73)),
            "boundary": game("away", capture(early, 45, 70)),
            "away-boundary": game("home", capture(early, 60, 30)),
            "after": game("home", capture("2026-11-06T20:01:00Z", 55, 99)),
        }
        report = validation.prospective_comparison(rows)
        self.assertEqual(report["completed_paired_games"], 5)
        d = report["diagnostics"]
        self.assertEqual(d["hybrid_vs_v2"], {"hybrid_only": 1, "v2_only": 3})
        self.assertEqual(d["high_confidence"]["all"], dict(n=3, wins=1, mean_forecast_pct=77.3, expected_wins=2.32))
        self.assertEqual(d["high_confidence"]["away"], dict(n=1, wins=0, mean_forecast_pct=77.0, expected_wins=.77))
        self.assertEqual([(row["favorite"], row["confidence_pct"]) for row in d["top_misses"]],
                         [("away", 77), ("home", 73)])
        self.assertEqual(d["top_misses"][0]["predicted_at"], recent)
        self.assertEqual(d["top_misses"][0]["away"], "Visita")

    def test_empty_paired_diagnostics_have_no_estimated_rate(self):
        report = validation.prospective_comparison({})
        d = report["diagnostics"]
        self.assertEqual(d["top_misses"], [])
        self.assertEqual(d["high_confidence"]["all"],
                         dict(n=0, wins=0, mean_forecast_pct=None, expected_wins=None))


if __name__ == "__main__":
    unittest.main()
