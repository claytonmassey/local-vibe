import { useEffect, useState } from "react";
import { Text } from "react-native";
import { api } from "@/lib/api";
import { colors, serif } from "@/components/ui";
import { Legal } from "./privacy";

export default function TermsScreen() {
  const [price, setPrice] = useState("$7.99");
  const [name, setName] = useState("The founding edition");
  const [refund, setRefund] = useState("");
  useEffect(() => {
    api.catalog().then((result) => {
      setPrice(result.edition.priceLabel);
      setName(result.edition.name);
      setRefund(result.edition.refundSummary);
    }).catch(() => undefined);
  }, []);
  return (
    <Legal title="Terms">
      <Text style={lede}>Posternia is a planner for promoting in local Facebook groups. You write the post, you publish it on Facebook, and you follow each group’s rules.</Text>
      <Text style={heading}>The service</Text>
      <Text style={body}>The app helps you find groups, keep a week plan, draft words, and mark a post done after you have published it yourself. Posternia does not post, comment, or message on Facebook for you.</Text>
      <Text style={body}>Group details can be incomplete. A listing is not a verified posting slot unless it is marked that way. Fixture groups are sample data and are labeled as such. You are responsible for checking the current rules before you post.</Text>
      <Text style={heading}>Your account</Text>
      <Text style={body}>You need an email and a password of at least 8 characters. Keep the password to yourself. You are responsible for activity on the account.</Text>
      <Text style={heading}>The edition</Text>
      <Text style={body}>{name} is listed at {price}. Until Stripe is connected, checkout is a test unlock and does not charge a card. {refund}</Text>
    </Legal>
  );
}

const heading = { fontFamily: serif, fontSize: 24, lineHeight: 28, color: colors.ink };
const lede = { fontSize: 18, lineHeight: 26, color: colors.ink };
const body = { lineHeight: 22, color: colors.ink };
