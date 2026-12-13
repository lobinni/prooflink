"""Tests for the rule functions of contracts/proof_link.py.

The contract imports the GenLayer runtime, which is not needed to test its rules: this module installs a small
stand-in for the runtime, imports the contract, and exercises the functions that decide a reading without a chain.
"""

import importlib.util
import json
import pathlib
import sys
import types
import unittest

CONTRACT = pathlib.Path(__file__).resolve().parents[2] / "contracts" / "proof_link.py"


def install_runtime_stand_in():
    """A minimal GenLayer runtime: just enough for the module to import and for the rules to run."""
    if "genlayer" in sys.modules:
        return

    runtime = types.ModuleType("genlayer")

    storage = types.ModuleType("genlayer.storage")

    class TreeMap(dict):
        @classmethod
        def __class_getitem__(cls, item):
            return dict

    storage.TreeMap = TreeMap
    storage.allow = lambda cls: cls

    types_module = types.ModuleType("genlayer.types")

    class Address(str):
        def __new__(cls, value):
            return super().__new__(cls, str(value).lower())

        @property
        def as_hex(self):
            return str(self)

    def u256(value=0):
        return int(value)

    types_module.Address = Address
    types_module.u256 = u256
    types_module.__all__ = ["Address", "u256"]

    contract_module = types.ModuleType("genlayer.contract")

    class Contract:
        pass

    contract_module.Contract = Contract

    class _Decorator:
        def __call__(self, function):
            return function

        @property
        def payable(self):
            return self

    public = types.SimpleNamespace(write=_Decorator(), view=_Decorator())

    class UserError(Exception):
        pass

    vm = types.SimpleNamespace(UserError=UserError, Return=type("Return", (), {}))
    message = types.SimpleNamespace(raw=lambda: {"datetime": "2026-01-01T00:00:00"}, sender_address=Address("0x" + "11" * 20))
    nondet = types.SimpleNamespace()

    runtime.storage = storage
    runtime.types = types_module
    runtime.contract = contract_module
    runtime.public = public
    runtime.vm = vm
    runtime.message = message
    runtime.nondet = nondet
    runtime.evm = types.SimpleNamespace()

    sys.modules["genlayer"] = runtime
    sys.modules["genlayer.storage"] = storage
    sys.modules["genlayer.types"] = types_module
    sys.modules["genlayer.contract"] = contract_module


def load_contract():
    install_runtime_stand_in()
    spec = importlib.util.spec_from_file_location("proof_link", CONTRACT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


contract = load_contract()


def launch_log(token, creator, config, metadata_uri, factory="0x" + "ab" * 20):
    """One LaunchCreated log: three indexed topics and one string in the data field."""
    raw = metadata_uri.encode("utf-8")
    padded = raw + b"\x00" * (-len(raw) % 32)
    data = "0x" + (32).to_bytes(32, "big").hex() + len(raw).to_bytes(32, "big").hex() + padded.hex()
    return {
        "address": factory,
        "topics": [
            "0x" + "cd" * 32,
            "0x" + "0" * 24 + token[2:],
            "0x" + "0" * 24 + creator[2:],
            hex(config),
        ],
        "data": data,
        "transactionHash": "0x" + "ef" * 32,
    }


class HostTests(unittest.TestCase):
    def test_host_normalises(self):
        self.assertEqual(contract.host("https://www.Example.org/path"), "example.org")
        self.assertEqual(contract.host("ftp://example.org"), "")

    def test_a_page_on_a_subdomain_counts_as_on_the_site(self):
        self.assertTrue(contract.on_site("https://docs.example.org/token", "https://example.org"))
        self.assertTrue(contract.on_site("https://example.org/token", "https://example.org"))

    def test_a_page_on_another_site_does_not(self):
        self.assertFalse(contract.on_site("https://example.org.evil.test/token", "https://example.org"))
        self.assertFalse(contract.on_site("https://other.example.net/token", "https://example.org"))


class ClaimTests(unittest.TestCase):
    def test_metadata_claims_are_normalised(self):
        claims = contract.claims({"website": "https://www.example.org", "twitter": "https://x.com/Example", "telegram": "@example"})
        self.assertEqual(claims, {"website": "https://www.example.org", "claimed_x": "example", "claimed_tg": "example"})

    def test_social_paths_that_are_not_accounts_are_dropped(self):
        self.assertEqual(contract.handle("https://x.com/share", "x"), "")
        self.assertEqual(contract.handle("@Example_Team", "x"), "example_team")

    def test_a_data_uri_is_decoded(self):
        self.assertEqual(contract.parse_data_uri("data:application/json,%7B%22a%22%3A1%7D"), b'{"a":1}')


class PageTests(unittest.TestCase):
    HTML = """
        <html><head><title>  Example   Project </title></head>
        <body><script>var token = "0xdead"</script>
        <p>The official contract is 0xAbCdEf0000000000000000000000000000000001 on this page.</p>
        <a href="https://x.com/example">X</a><a href="https://t.me/example">Telegram</a></body></html>
    """

    def test_visible_text_drops_markup_and_scripts(self):
        title, text, xs, tgs = contract.page_parts(self.HTML)
        self.assertEqual(title, "Example Project")
        self.assertNotIn("var token", text)
        self.assertIn("official contract", text)
        self.assertEqual(xs, ["example"])
        self.assertEqual(tgs, ["example"])

    def test_passages_are_taken_around_the_address(self):
        _, text, _, _ = contract.page_parts(self.HTML)
        found = contract.snippets(text, "0xAbCdEf0000000000000000000000000000000001")
        self.assertEqual(len(found), 1)
        self.assertIn("official contract", found[0])

    def test_at_most_three_passages(self):
        text = " ".join(f"0xAbCdEf0000000000000000000000000000000001 #{i}" for i in range(10))
        self.assertEqual(len(contract.snippets(text, "0xAbCdEf0000000000000000000000000000000001")), 3)


class RoleTests(unittest.TestCase):
    def test_exactly_one_role_word_wins(self):
        self.assertEqual(contract.role_of("The answer is OFFICIAL."), "OFFICIAL")
        self.assertEqual(contract.role_of("listing"), "LISTING")

    def test_no_role_or_two_roles_is_other(self):
        self.assertEqual(contract.role_of("the page is silent"), "OTHER")
        self.assertEqual(contract.role_of("OFFICIAL but also WARNING"), "OTHER")


class OutcomeTests(unittest.TestCase):
    def reading(self, **overrides):
        base = {"state": "ok", "address_on_page": 1, "text_chars": 400, "role": "OFFICIAL"}
        base.update(overrides)
        return base

    def test_a_page_presenting_the_token_links(self):
        self.assertEqual(contract.outcome(self.reading(), bonded=False), (contract.LINKED, "the site presents the token as its own"))

    def test_a_listing_page_does_not_link(self):
        state, reason = contract.outcome(self.reading(role="LISTING"), bonded=False)
        self.assertEqual(state, contract.NOT_LINKED)
        self.assertIn("only lists", reason)

    def test_a_page_without_the_address_does_not_link(self):
        state, reason = contract.outcome(self.reading(address_on_page=0), bonded=False)
        self.assertEqual(state, contract.NOT_LINKED)
        self.assertIn("not on the page", reason)

    def test_a_page_that_rendered_nothing_is_unclear(self):
        state, reason = contract.outcome(self.reading(address_on_page=0, text_chars=0), bonded=False)
        self.assertEqual(state, contract.UNCLEAR)
        self.assertIn("no text", reason)

    def test_a_short_page_without_the_address_still_counts_as_missing(self):
        state, _ = contract.outcome(self.reading(address_on_page=0, text_chars=40), bonded=True)
        self.assertEqual(state, contract.NOT_LINKED)

    def test_a_wrong_page_is_refused_but_breaks_a_bonded_link(self):
        refused = contract.outcome({"state": "page_not_on_claimed_site"}, bonded=False)
        self.assertEqual(refused[0], contract.REFUSED)
        broken = contract.outcome({"state": "page_not_on_claimed_site"}, bonded=True)
        self.assertEqual(broken[0], contract.NOT_LINKED)

    def test_an_unreachable_page_is_unclear(self):
        self.assertEqual(contract.outcome({"state": "page_unreachable"}, bonded=True)[0], contract.UNCLEAR)


class AgreementTests(unittest.TestCase):
    def reading(self, **overrides):
        base = {"state": "ok", "token": "0x" + "11" * 20, "creator": "0x" + "22" * 20, "config": 1,
                "launch_tx": "0x" + "33" * 32, "metadata_sha256": "aa", "website": "https://example.org",
                "claimed_x": "example", "claimed_tg": "", "x_linked": True, "tg_linked": False,
                "address_on_page": 1, "outcome": contract.LINKED}
        base.update(overrides)
        return base

    def test_a_validator_accepts_an_identical_reading(self):
        leader = self.reading()
        self.assertTrue(contract.agree(leader, self.reading(), strict=True))

    def test_a_validator_refuses_a_different_code_decided_field(self):
        leader = self.reading()
        mine = self.reading(website="https://other.example.org")
        self.assertFalse(contract.agree(leader, mine, strict=True))

    def test_only_a_plain_check_accepts_a_cautious_leader(self):
        leader = self.reading(outcome=contract.UNCLEAR)
        mine = self.reading(outcome=contract.LINKED)
        self.assertTrue(contract.agree(leader, mine, strict=False))
        self.assertFalse(contract.agree(leader, mine, strict=True))


class LaunchTests(unittest.TestCase):
    def setUp(self):
        self.factory = "0x" + "ab" * 20
        contract.LAUNCH_FACTORY = self.factory

    def test_a_launch_log_decodes(self):
        token = "0x" + "11" * 20
        creator = "0x" + "22" * 20
        log = launch_log(token, creator, 7, "data:application/json,%7B%7D", factory=self.factory)
        decoded = contract.decode_launch(log)
        self.assertEqual(decoded["token"], token)
        self.assertEqual(decoded["creator"], creator)
        self.assertEqual(decoded["config"], 7)
        self.assertEqual(decoded["metadata_uri"], "data:application/json,%7B%7D")
        self.assertEqual(contract.parse_data_uri(decoded["metadata_uri"]), b"{}")
        self.assertEqual(decoded["launch_tx"], "0x" + "ef" * 32)

    def test_a_log_from_another_contract_is_rejected(self):
        log = launch_log("0x" + "11" * 20, "0x" + "22" * 20, 1, "{}", factory="0x" + "99" * 20)
        with self.assertRaises(ValueError):
            contract.decode_launch(log)

    def test_a_log_with_the_wrong_topic_count_is_rejected(self):
        log = launch_log("0x" + "11" * 20, "0x" + "22" * 20, 1, "{}", factory=self.factory)
        log["topics"] = log["topics"][:2]
        with self.assertRaises(ValueError):
            contract.decode_launch(log)

    def test_malformed_hex_is_rejected(self):
        log = launch_log("0x" + "11" * 20, "0x" + "22" * 20, 1, "{}", factory=self.factory)
        log["data"] = "not hex"
        with self.assertRaises(ValueError):
            contract.decode_launch(log)


if __name__ == "__main__":
    unittest.main()
