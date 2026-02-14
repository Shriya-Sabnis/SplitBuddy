import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import LoginScreen from './screens/LoginScreen';
import SignupScreen from './screens/SignupScreen';
import HomeScreen from './screens/HomeScreen';
import CreateGroupScreen from './screens/CreateGroupScreen';
import GroupDetailsScreen from './screens/GroupDetailsScreen';
import AddBillScreen from './screens/AddBillScreen';
import BillSplitTypeScreen from './screens/BillSplitTypeScreen';
import CaptureReceiptScreen from './screens/CaptureReceiptScreen';
import AddByAmountScreen from './screens/AddByAmountScreen';
import SelectMembersScreen from './screens/SelectMembersScreen';
import MatchItemsScreen from './screens/MatchItemsScreen';
import BillDetailsScreen from './screens/BillDetailsScreen';
import UPISetupScreen from './screens/UPISetupScreen';
import PaymentScreen from './screens/PaymentScreen';
import PaymentHistoryScreen from './screens/PaymentHistoryScreen';
import EqualSplitScreen from './screens/EqualSplitScreen';

const Stack = createNativeStackNavigator();

export default function App() {
  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Login" screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Signup" component={SignupScreen} />
        <Stack.Screen name="UPISetup" component={UPISetupScreen} options={{ gestureEnabled: false }} />
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen name="CreateGroup" component={CreateGroupScreen} />
        <Stack.Screen name="GroupDetails" component={GroupDetailsScreen} />
        <Stack.Screen name="AddBill" component={AddBillScreen} />
        <Stack.Screen name="EqualSplit" component={EqualSplitScreen} options={{ headerShown: false }} />
        <Stack.Screen name="BillSplitType" component={BillSplitTypeScreen} />
        <Stack.Screen name="CaptureReceipt" component={CaptureReceiptScreen} />
        <Stack.Screen name="AddByAmount" component={AddByAmountScreen} />
        <Stack.Screen name="SelectMembers" component={SelectMembersScreen} />
        <Stack.Screen name="MatchItems" component={MatchItemsScreen} />
        <Stack.Screen name="BillDetails" component={BillDetailsScreen} />
        <Stack.Screen name="Payment" component={PaymentScreen} />
        <Stack.Screen name="PaymentHistory" component={PaymentHistoryScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
